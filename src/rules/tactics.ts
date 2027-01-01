import { breaches, fieldCells, fieldHeight, fieldWidth, finds, heightAt, place, posts, readPlan, sizeField, ways, type Battlefield, type Site, type Way } from './battlefield.ts'
import { people, person, trades, type Trait } from './people.ts'
import { enemy, machine, profiles, unit, type Role, type Unit } from './units.ts'
import type { Struck } from '../engine/impact.ts'
export type { Unit } from './units.ts'

// The rules of a mission. No drawing, no clock: orders go in, and `cues` say what happened so the view can
// play it back. The cues, line-of-sight and enemy judgement follow Rangers. Stealth, swarm and graze are new.

export type Kind = 'sabotage' | 'heist' | 'prison' | 'assassination' | 'convoy' | 'defence' | 'hijack' | 'boarding' | 'core' | 'strike'
export type Cue =
  | { kind: 'blast'; actor: number; from: number; to: number; grenade: boolean; victims: number[]; down: number[] }
  | { kind: 'reload'; actor: number; from: number; to: number }
  | { kind: 'step'; actor: number; from: number; to: number }
  | {
      kind: 'fire'; reaction?: boolean; attack?: 'melee' | 'suppress'; execution?: boolean
      actor: number; from: number; to: number; target: number; hit: boolean; down: boolean
      struck?: Struck; dealt?: number; graze?: boolean; behind?: number; gone?: boolean; out?: [number, number]
    }
  | { kind: 'heal'; actor: number; target: number; label?: string }

// What the lab and the workshop have done for the squad.
export type Mods = { aim: number; power: number; health: number; blast: number; charges: number; patch: number; swarm: number; graze: number; quiet: number; pierce: number; speed: number; hack: number; keys: number }
export const noMods: Mods = { aim: 0, power: 0, health: 0, blast: 0, charges: 0, patch: 0, swarm: 0, graze: 0, quiet: 0, pierce: 0, speed: 0, hack: 0, keys: 0 }
export type Fighter = { name: string; rank: number; trait: Trait; hp?: number; aim?: number }
export type Mission = { kind: Kind; site: Site; threat: number; seed: number; turned?: boolean; captives?: string[]; target?: string; adapted?: Adapted; way?: Way; twist?: Twist; extra?: Extra
  // After a ship fight: how many clamps held, and who was at which station.
  clamps?: number; posts?: string[] }
// What's different about this one.
export type Twist = 'night' | 'inspection' | 'civilians' | 'dogs' | 'storm' | 'knew' | 'friend'
export const twists: Record<Twist, [string, string]> = {
  night: ['Night shift', 'Guards see 3 tiles less. You can’t see past 8, and long shots are worse for everybody'],
  inspection: ['Inspection', 'An officer is visiting, with an escort'],
  civilians: ['Civilians about', 'An alarm here costs unrest. Explosives cost a lot more'],
  dogs: ['Dog day', 'Twice the hounds, and fewer people'],
  storm: ['Storm', 'No eyes in the air, and shots past 8 tiles are poor'],
  knew: ['They knew', 'Guards see further, and their reserves are already on the way when the alarm goes'],
  friend: ['Old friend', 'One of the guards knows one of yours. Get them close, and they can talk'],
}
// What you could stay for, if you thought it was worth it.
export type Extra = 'orderbook' | 'minds' | 'ledger' | 'records' | 'sled' | 'alive' | 'air' | 'informer' | 'officer'
export const extras: Record<Extra, { title: string; brief: string; gain: string; take?: string }> = {
  orderbook: { title: 'The order book', brief: 'It’s in the works office. Somebody has to carry it out.', gain: '+10 intel', take: 'Take the book' },
  minds: { title: 'Get them out', brief: 'There are three racks still running. One mind to a fighter, and they’re heavy.', gain: 'Lattice −1.5 each, and some will want to fight', take: 'Lift them out' },
  ledger: { title: 'The ledger', brief: 'Next month’s movements, in the counting room. Carry it out.', gain: 'Every job scouted for free, this week and next', take: 'Take the ledger' },
  records: { title: 'The medical records', brief: 'In the guardroom cabinet. Carry them out.', gain: '+12 intel', take: 'Take the records' },
  sled: { title: 'Steal a sled', brief: 'Drive one off instead of wrecking it. Whoever’s driving goes with it, and everybody hears.', gain: '+45 supplies', take: 'Drive it off' },
  alive: { title: 'Take them alive', brief: 'Catch them unaware, pinned or half dead, tie them up, and carry them out.', gain: 'A technology for nothing. They talk', take: 'Tie them up' },
  air: { title: 'Say the rest', brief: 'Hold the console for two more turns after the message is out.', gain: '+8 unrest here and next door' },
  informer: { title: 'Find who talked', brief: 'They’ll come in with the second wave to point people out, and they won’t stay long. Don’t let them leave.', gain: '+3 secrecy, +1 loyalty' },
  officer: { title: 'Take their officer', brief: 'They come over with the second wave. Pin them or half kill them, then tie them up.', gain: '+15 intel, and signature drops 10 further', take: 'Tie them up' },
}
// What the Concord has learnt about how you fight.
export type Adapted = { blast: number; quiet: number; range: number }

export type Tactical = ReturnType<typeof deploy>
export type Verdict = 'won' | 'lost' | 'away'

export const col = (p: number, _?: Battlefield) => p % fieldWidth
export const row = (p: number, _?: Battlefield) => Math.floor(p / fieldWidth)
export const distance = (a: number, b: number) => Math.hypot(col(a) - col(b), row(a) - row(b))
const beside = (a: number, b: number) => Math.max(Math.abs(col(a) - col(b)), Math.abs(row(a) - row(b))) === 1
export const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
const step = (p: number, dx: number, dz: number) => {
  const x = col(p) + dx, z = row(p) + dz
  return x < 0 || z < 0 || x >= fieldWidth || z >= fieldHeight ? -1 : z * fieldWidth + x
}

export function rand(t: { seed: number }) {
  t.seed = (t.seed + 0x6d2b79f5) | 0
  let a = Math.imul(t.seed ^ (t.seed >>> 15), 1 | t.seed)
  a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296
}
const pick = <V>(t: { seed: number }, list: readonly V[]) => list[Math.floor(rand(t) * list.length)]

export const quota: Record<Kind, { title: string; brief: string }> = {
  sabotage: { title: 'Sabotage', brief: 'Plant a charge on all three marks, then get everybody out.' },
  heist: { title: 'Heist', brief: 'Empty at least two of the strongboxes, then get out.' },
  prison: { title: 'Prison break', brief: 'Cut the prisoners loose and walk them out. One is enough. All of them is better.' },
  assassination: { title: 'Assassination', brief: 'Kill the governor before they reach the far side. Then leave.' },
  convoy: { title: 'Convoy ambush', brief: 'Wreck all three cargo sleds before the convoy moves off, then get out.' },
  defence: { title: 'Cell defence', brief: 'Keep the safe house standing until the cell has got away.' },
  hijack: { title: 'Hijack the signal', brief: 'Start the broadcast, then keep somebody by the console until it’s gone out.' },
  boarding: { title: 'Repel boarders', brief: 'They’re on the ship. Hold until the engines light.' },
  core: { title: 'The Lattice core', brief: 'Plant charges on all four pillars. This is the one that counts.' },
  strike: { title: 'The strike', brief: 'Let go both mooring clamps, then get everybody up the ramp.' },
}
export const sites: Record<Kind, Site> = { sabotage: 'works', heist: 'vault', prison: 'prison', assassination: 'residence', convoy: 'road', defence: 'hideout', hijack: 'tower', boarding: 'ship', core: 'core', strike: 'dock' }
// Rounds a defence has to last, rounds a broadcast takes, and when the trucks leave.
export const holdFor = 7, airtime = 3, trucksLeave = 10

// Who's on guard. The harder the region, the further down the list they get.
const ladder: Role[][] = [
  ['Operator', 'Operator', 'Marauder', 'Picket'],
  ['Operator', 'Marauder', 'Picket', 'Picket', 'Sentinel', 'Tick'],
  ['Marauder', 'Picket', 'Picket', 'Sentinel', 'Gunner', 'Hunter', 'Tick'],
  ['Marauder', 'Picket', 'Picket', 'Gunner', 'Bulwark', 'Warden', 'Hunter', 'Sentinel', 'Tick', 'Longarm', 'Mender', 'Rampart'],
  ['Marauder', 'Picket', 'Picket', 'Gunner', 'Warden', 'Hunter', 'Tick', 'Longarm', 'Mender', 'Rampart', 'Titan'],
  ['Picket', 'Picket', 'Gunner', 'Hunter', 'Tick', 'Longarm', 'Mender', 'Rampart', 'Titan'],
]
const tier = (t: { threat: number }, up = 0) => ladder[Math.max(0, Math.min(ladder.length - 1, t.threat - 1 + up))]
function recruitFoe(t: Tactical, pos: number, given: Partial<Unit> = {}, up = 0) {
  let role = pick(t, tier(t, up))
  if (t.twist === 'dogs' && rand(t) < 0.4) role = 'Hunter'
  if (t.twist === 'storm' && role === 'Sentinel') role = 'Marauder'
  // They bring the answer to whatever hurt them last time.
  const a = t.adapted
  if (rand(t) < 0.16 * a.range) role = 'Bulwark'
  else if (rand(t) < 0.16 * a.quiet && t.twist !== 'storm') role = 'Sentinel'
  // One or two of these make a fight interesting. Four make it a chore.
  const most = { Mender: 1, Longarm: 1, Rampart: 2, Tick: 3, Titan: 2 }[role as string]
  if (most && living(t, true).filter((v) => v.role === role).length >= most) role = 'Picket'
  const e = enemy(role, pos, given)
  if (a.blast > 1 && !machine(e)) e.max = e.hp = e.hp + 1
  return e
}

export function deploy(m: Mission, squad: Fighter[], mods: Mods = noMods) {
  sizeField()
  const { field, walls, low, marks } = readPlan(m.site, m.turned)
  const way = m.way && ways[m.site]?.[m.way]?.at.map((v) => place(v, m.turned)), here = m.extra === 'minds' ? 3 : m.extra && ['orderbook', 'ledger', 'records'].includes(m.extra) ? 1 : 0
  const t = {
    kind: m.kind, site: m.site, threat: m.threat, seed: m.seed, mods, adapted: m.adapted ?? { blast: 0, quiet: 0, range: 0 },
    field, walls,
    // Everything you can't stand on. The first part is walls, the rest is what you hide behind.
    cover: [...walls, ...low],
    shut: [...field.doors],
    worn: {} as Record<number, number>,
    terrain: -1,
    units: [] as Unit[],
    cues: [] as Cue[],
    round: 1,
    selected: 0,
    exits: m.kind === 'strike' ? marks.A : m.way === 'cell' && way ? [...marks.E, ...way] : marks.E,
    twist: m.twist, extra: m.extra,
    // What there is to carry off, and who's got it.
    finds: (finds[m.site] ?? []).slice(0, here).map((v) => ({ pos: place(v, m.turned), by: -1 })),
    talked: '',
    // They come in where they're clamped on, so fewer clamps means fewer ways in.
    entries: m.clamps ? marks.R.filter((p) => breaches.some(([a, b], i) => (i + (Math.abs(m.seed) % 3)) % 3 < m.clamps! && Math.floor(p / fieldWidth) >= a && Math.floor(p / fieldWidth) <= b)) : marks.R,
    spots: marks.O.map((pos) => ({ pos, done: false, gone: false })),
    // The round it all went wrong. Zero while nobody knows you're there.
    alarm: 0,
    wave: 0,
    waves: 0,
    airing: 0,
    cleared: false,
    // Who's already had a go at each target this round.
    bites: {} as Record<number, number[]>,
    // Ground a Colossus has marked, and the round its missiles get there.
    strikes: [] as { pos: number; by: number; round: number }[],
    hush: mods.quiet,
    log: [] as string[],
    tally: { kills: 0, blasts: 0, knives: 0, shots: 0, swarm: 0 },
    over: undefined as Verdict | undefined,
  }
  // The ones nearest the way in go first.
  const starts = way ?? [...marks.E].sort((a, b) => (m.site === 'hideout' || m.site === 'ship' ? 0 : distance(b, 0) - distance(a, 0)))
  squad.forEach((f, i) => {
    const who = person(f.name), job = trades[who.trade], hp = job.hp + f.rank + mods.health + (f.trait === 'tough' ? 2 : 0)
    t.units.push(unit(m.posts?.includes(f.name) ? place(posts[m.posts.indexOf(f.name)], m.turned) : starts[i % starts.length], {
      crew: f.name, name: f.name, from: who.from, trade: who.trade, coat: job.coat, body: who.from === 'Krell' ? 'veyri' : 'human', trait: f.trait, max: hp, hp: Math.min(hp, f.hp ?? hp),
      aim: job.aim + (f.aim ?? 0) + f.rank * 3 + mods.aim + (f.trait === 'steady' ? 5 : 0), power: job.power + mods.power, knife: job.knife + (f.trait === 'sharp' ? 2 : 0), speed: job.speed + mods.speed + (f.trait === 'quick' ? 1 : 0),
      range: job.range, uses: job.uses + (who.trade === 'saboteur' ? mods.charges : who.trade === 'slicer' ? mods.hack : 0),
    }))
  })
  if (m.site === 'road') {
    // Trucks are something to hide behind until they aren't.
    t.cover = t.cover.filter((p) => !marks.O.includes(p))
    t.spots = marks.O.filter((_, i) => i % 2 === 0).map((pos) => ({ pos, done: false, gone: false }))
    t.cover.push(...marks.O)
  } else if (m.kind !== 'assassination') t.cover.push(...marks.O)
  if (m.kind === 'prison') marks.V.forEach((pos, i) => {
    const known = m.captives?.[i] ? person(m.captives[i]) : undefined
    t.units.push(unit(pos, { crew: known?.name ?? '', name: known?.name ?? 'Prisoner', role: 'Captive', held: true, from: known?.from ?? 'Human', trade: known?.trade ?? 'slicer', body: known?.from === 'Krell' ? 'veyri' : 'human', coat: 0xc8702a, hp: 4, max: 6, aim: 45, power: 1, knife: 2, range: 6 }))
  })
  if (m.kind === 'defence') marks.V.forEach((pos, i) => t.units.push(unit(pos, { name: 'Cell member ' + ['I', 'II', 'III'][i], role: 'Captive', trade: 'saboteur', coat: 0x8a6a3a, hp: 5, max: 5, aim: 55, power: 2, freed: true })))
  if (m.kind === 'assassination') marks.V.forEach((pos) => t.units.push(enemy('Captain', pos, { name: m.target ?? 'The governor', coat: 0xe8dcc0, vip: true, prize: m.extra === 'alive', max: 8 + m.threat, hp: 8 + m.threat, leader: false, speed: 5, face: [0, 1] })))
  if (m.kind !== 'defence' && m.kind !== 'boarding') {
    const few = Math.max(0, 3 - m.threat)
    const posts = marks.g.concat(marks.h).filter((_, i, all) => i >= 0 && (few === 0 || i % Math.ceil(all.length / few + 1) !== 1))
    // Whoever let you in has made sure nobody's standing on the hatch.
    const clearOf = (pos: number) => !way?.some((p) => distance(p, pos) < 2.6)
    for (const pos of posts) if (clearOf(pos)) t.units.push(recruitFoe(t, pos))
    if (m.twist === 'inspection') {
      const pos = freeNear(t, marks.L[0] ?? posts[0])
      if (clearOf(pos)) t.units.push(enemy('Captain', pos, { name: 'Inspector' }))
      if (m.threat > 1) t.units.push(recruitFoe(t, freeNear(t, marks.L[0] ?? posts[0])))
    }
    if (m.threat > 1 || m.kind === 'core') for (const pos of marks.L) if (clearOf(pos) && !occupant(t, pos)) t.units.push(enemy('Captain', pos))
    if (m.threat > 3) marks.T.forEach((pos, i) => t.units.push(enemy(m.kind === 'core' && !i ? 'Colossus' : m.threat > 4 ? 'Titan' : 'Gunner', pos)))
    for (const e of t.units) if (e.hostile) {
      beat(t, e)
      // Nobody's looking at the landing when you land.
      for (let n = 0; n < 4 && t.units.some((u) => !u.hostile && !u.held && notices(t, e, u.pos, u)); n++) e.face = [-e.face[1] || 0, e.face[0] || 0]
    }
    if (way) t.units = t.units.filter((e) => !e.hostile || e.vip || !t.units.some((u) => !u.hostile && !u.held && notices(t, e, u.pos, u)))
    if (m.twist === 'friend') {
      const who = t.units.filter((e) => e.hostile && e.body === 'human' && !e.vip && !e.leader)
      if (who.length) pick(t, who).friend = pick(t, squad).name
    }
  } else {
    t.alarm = 1
    t.wave = 2
    for (let i = 0; i < (m.clamps ? m.clamps + 1 : 2) + Math.floor(m.threat / 2); i++) t.units.push(recruitFoe(t, freeNear(t, pick(t, t.entries)), { alert: true }))
  }
  t.log.push(t.alarm ? 'They’re already here' : 'Nobody knows you’re here')
  updateSight(t)
  t.selected = 0
  return t
}
// Every guard walks between two places, and looks where they're going.
function beat(t: Tactical, e: Unit) {
  if (e.role === 'Titan' || e.role === 'Colossus' || e.role === 'Longarm' || e.vip || e.leader) {
    e.route = [e.pos]
    e.face = pick(t, sides) as [number, number]
    return
  }
  const near = [...paths(t, { ...e, speed: 7 })].filter(([p, r]) => r.length > 3 && !r.some((q) => t.shut.includes(q)) && p !== e.pos).map(([p]) => p)
  e.route = near.length ? [pick(t, near), e.pos] : [e.pos]
  const [to] = e.route
  e.face = to === e.pos ? (pick(t, sides) as [number, number]) : heading(e.pos, to)
}
const heading = (a: number, b: number): [number, number] => {
  const dx = col(b) - col(a), dz = row(b) - row(a)
  return Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz)]
}

// ---- Who's where ----
export const present = (u: Unit) => !u.gone && !u.left && !u.inbound
export const living = (t: Tactical, hostile: boolean) => t.units.filter((u) => u.hostile === hostile && u.hp > 0 && present(u) && !u.held)
// Everybody the player gives orders to.
export const ours = (t: Tactical) => living(t, false)
const occupant = (t: Tactical, p: number) => t.units.find((u) => u.pos === p && u.hp > 0 && present(u))
export const fallen = (t: Tactical, p: number) => t.units.find((u) => u.pos === p && !u.hp && !u.hostile && present(u) && (u.bleeding > 0 || u.stable) && !u.carried)
export const covered = (t: Tactical, p: number) => sides.some(([dx, dz]) => t.cover.includes(step(p, dx, dz)))
export const spotted = (t: Tactical, p: number) => t.field.sight.has(p)
export const reach = (u: Unit) => Math.max(1, u.speed - (u.carrying >= 0 ? 2 : 0) - u.load)
function freeNear(t: Tactical, p: number) {
  for (const [q] of paths(t, unit(p, { speed: 8, hp: 1 }))) if (!occupant(t, q)) return q
  return p
}

// Every tile somebody can get to with one action, and the way there.
export function paths(t: Tactical, u: Unit): Map<number, number[]> {
  const routes = new Map<number, number[]>([[u.pos, []]]), shut = new Set(t.cover)
  for (const v of t.units) if (v !== u && v.hp > 0 && present(v)) shut.add(v.pos)
  let edge = [u.pos]
  for (let i = 0; i < reach(u); i++) {
    const next: number[] = []
    for (const p of edge) for (const [dx, dz] of sides) {
      const q = step(p, dx, dz)
      if (q < 0 || routes.has(q) || shut.has(q)) continue
      routes.set(q, [...routes.get(p)!, q])
      next.push(q)
    }
    edge = next
  }
  return routes
}
// How far everywhere is from one place, walking.
export function approach(t: Tactical, goals: number[]) {
  const cost = new Map(goals.map((g) => [g, 0])), shut = new Set(t.cover)
  for (const [p, d] of cost) for (const [dx, dz] of sides) {
    const q = step(p, dx, dz)
    if (q < 0 || cost.has(q) || shut.has(q)) continue
    cost.set(q, d + 1)
  }
  return cost
}

// ---- Seeing ----
let solid = new Set<number>(), solidFor: number[] | undefined, solidDoors: number[] | undefined
function opaque(t: Tactical) {
  if (solidFor !== t.walls || solidDoors !== t.shut) {
    solid = new Set([...t.walls, ...t.shut])
    solidFor = t.walls
    solidDoors = t.shut
  }
  return solid
}
function clear(t: Tactical, a: number, b: number) {
  const block = opaque(t), ax = col(a), az = row(a), dx = col(b) - ax, dz = row(b) - az, n = Math.ceil(Math.hypot(dx, dz) * 5)
  for (let i = 1; i < n; i++) {
    const p = Math.round(az + (dz * i) / n) * fieldWidth + Math.round(ax + (dx * i) / n)
    if (p !== a && p !== b && block.has(p)) return false
  }
  return true
}
// From a wall you can step out to either side and shoot round it. The tiles you'd step to.
function leans(t: Tactical, p: number) {
  const block = opaque(t), out = [p]
  for (const [dx, dz] of sides) {
    if (!block.has(step(p, dx, dz))) continue
    for (const [sx, sz] of [[dz, dx], [-dz, -dx]]) {
      const q = step(p, sx, sz)
      if (q >= 0 && !t.cover.includes(q) && !t.shut.includes(q)) out.push(q)
    }
  }
  return out
}
// The line between two places, and which way each end had to lean to get one.
export function lineOf(t: Tactical, a: number, b: number): [number, number] | undefined {
  if (clear(t, a, b)) return [a, b]
  const from = leans(t, a), to = leans(t, b)
  for (const p of from) for (const q of to) if (clear(t, p, q)) return [p, q]
}
export const visible = (t: Tactical, a: number, b: number) => a === b || !!lineOf(t, a, b)
export function updateSight(t: Tactical) {
  const sight = new Set<number>(), eyes = [...new Set(ours(t).flatMap((u) => leans(t, u.pos)))]
  for (const p of fieldCells) if (eyes.some((e) => e === p || ((t.twist !== 'night' || distance(e, p) <= 8) && clear(t, e, p)))) sight.add(p)
  t.field.sight = sight
}

// ---- Being seen ----
const farsight = 7
// How well a guard sees one tile. Behind something, or behind them, they have to be a lot closer.
export function notices(t: Tactical, e: Unit, p: number, u?: Unit) {
  if (e.alert || e.hp <= 0 || u?.unseen || (e.friend && e.friend === u?.crew)) return false
  const dx = col(p) - col(e.pos), dz = row(p) - row(e.pos), d = Math.hypot(dx, dz)
  const less = (u?.trade === 'ghost' ? 2 : 0) + (u?.trait === 'quiet' ? 1 : 0) + ((u?.carrying ?? -1) >= 0 ? -1 : 0)
  const ahead = d ? (dx * e.face[0] + dz * e.face[1]) / d : 1
  const far = ahead > 0.45 ? (e.role === 'Sentinel' ? farsight + 2 : farsight) + (t.twist === 'night' ? -3 : t.twist === 'knew' ? 1 : 0) - (shelter(t, e.pos, p) ? 3 : 0) : 1.5
  return d <= Math.max(1.5, far - (ahead > 0.45 ? less : 0)) && clear(t, e.pos, p)
}
// Everywhere the guards you know about are watching, for whoever's asking.
export function watched(t: Tactical, u?: Unit) {
  const out = new Set<number>()
  if (t.alarm) return out
  const guards = living(t, true).filter((e) => spotted(t, e.pos)), shut = new Set(t.walls)
  for (const p of fieldCells) if (!shut.has(p) && guards.some((e) => notices(t, e, p, u && { ...u, unseen: false }))) out.add(p)
  return out
}
export function raise(t: Tactical, why: string) {
  if (t.alarm) return
  t.alarm = t.round
  t.wave = t.round + (t.twist === 'knew' ? 1 : 3)
  t.log.push(why)
  for (const e of t.units) if (e.hostile) e.alert = true
}

// ---- Shooting ----
// What's between a shot from `a` and whoever's at `b`: 0 for nothing, 25 for low cover, 40 for a wall.
export function shelter(t: Tactical, a: number, b: number) {
  const dx = col(a) - col(b), dz = row(a) - row(b), d = Math.hypot(dx, dz) || 1
  let best = 0
  for (const [sx, sz] of sides) {
    if ((dx * sx + dz * sz) / d < 0.5) continue
    const p = step(b, sx, sz)
    if (p === a || !t.cover.includes(p)) continue
    best = Math.max(best, t.walls.includes(p) ? 40 : 25)
  }
  return best
}
const shield = (t: Tactical, a: number, b: number) => {
  const dx = col(a) - col(b), dz = row(a) - row(b), d = Math.hypot(dx, dz) || 1
  return sides.map(([sx, sz]) => [(dx * sx + dz * sz) / d, step(b, sx, sz)] as const).filter(([way, p]) => way >= 0.5 && p !== a && t.cover.includes(p)).sort((x, y) => y[0] - x[0])[0]?.[1]
}
export const flanked = (t: Tactical, a: number, b: number) => covered(t, b) && !shelter(t, a, b)
// How many other people have already gone for this one this round.
export function pack(t: Tactical, a: Unit, b: Unit) {
  if (a.hostile || !b.hostile) return 0
  const others = (t.bites[t.units.indexOf(b)] ?? []).filter((i) => t.units[i] !== a).length
  return Math.min(4, others + (others && a.trait === 'pack' ? 1 : 0))
}
export type Factor = [string, number]
export function factors(t: Tactical, a: Unit, b: Unit): Factor[] {
  const d = distance(a.pos, b.pos), list: Factor[] = [['Aim', a.aim]], add = (what: string, n: number) => n && list.push([what, n])
  const swarm = pack(t, a, b), hide = machine(b) && b.body === 'drone' ? 0 : shelter(t, a.pos, b.pos)
  add('Swarm', swarm * (10 + t.mods.swarm * 3))
  add('Close', d <= 3 ? Math.round((4 - d) * 6) : 0)
  add('Distance', d > 7 ? -Math.round((d - 7) * (a.trade === 'ghost' && !a.hostile ? 1 : 3)) : 0)
  if (t.twist === 'night') add('Dark', d > 6 ? -10 : 0)
  if (t.twist === 'storm') add('Rain', d > 8 ? -20 : 0)
  add(hide === 40 ? 'Behind a wall' : 'In cover', -Math.max(0, hide - (a.hostile ? 0 : t.mods.pierce)))
  add('Flanked', flanked(t, a.pos, b.pos) ? 12 : 0)
  add('Higher ground', heightAt(t.field, a.pos) > heightAt(t.field, b.pos) ? 10 : 0)
  add('Hunkered down', b.guard ? -25 : 0)
  add('Linked', a.role === 'Picket' && a.hostile ? 5 * Math.min(3, living(t, true).filter((v) => v !== a && v.role === 'Picket' && distance(v.pos, a.pos) <= 5).length) : 0)
  add('Behind a Rampart', b.role !== 'Rampart' && living(t, b.hostile).some((v) => v.role === 'Rampart' && !v.suppressed && distance(v.pos, b.pos) <= 2.3) ? -20 : 0)
  add('Shield', (b.role === 'Bulwark' || b.role === 'Rampart') && d > 2 && !b.suppressed && !swarm ? -30 : 0)
  add('Pinned', a.suppressed ? -30 : 0)
  add('Officer', a.hostile && !a.leader && living(t, true).some((v) => v.leader && distance(v.pos, a.pos) <= 6) ? 10 : 0)
  return list
}
const inReach = (t: Tactical, a: Unit, b: Unit) => a.hp > 0 && b.hp > 0 && present(b) && !b.held && !b.unseen && distance(a.pos, b.pos) <= (a.range === 1 ? 1.5 : a.range)
export function chance(t: Tactical, a: Unit, b: Unit) {
  if (!inReach(t, a, b) || !visible(t, a.pos, b.pos)) return 0
  if (a.range === 1) return 90
  return Math.max(5, Math.min(98, factors(t, a, b).reduce((n, [, v]) => n + v, 0)))
}
export const grazeBand = (t: Tactical, a: Unit) => (a.hostile ? 10 : 15 + t.mods.graze + (a.trait === 'lucky' ? 10 : 0))
export function damage(t: Tactical, a: Unit, b: Unit) {
  const raw = a.power + pack(t, a, b) + (flanked(t, a.pos, b.pos) ? 1 : 0)
  return Math.max(1, raw - Math.max(0, b.armour - (a.hostile ? 0 : t.mods.pierce > 0 ? 1 : 0)))
}

function hurt(t: Tactical, by: Unit | undefined, u: Unit, much: number) {
  const dealt = Math.min(u.hp, much)
  u.hp -= dealt
  if (u.hp > 0) return dealt
  u.watch = 0
  u.lock = -1
  u.suppressed = u.guard = false
  if (u.carrying >= 0) drop(t, u)
  if (u.hostile) {
    t.tally.kills++
    if (by && !by.hostile) by.kills++
  } else if (u.turned) u.bleeding = 0
  // Somebody well past saving is dead. Everybody else has three rounds.
  else if (much - dealt < 5 && !u.freed && (u.crew || u.role === 'Captive')) u.bleeding = 3
  return dealt
}
function drop(t: Tactical, u: Unit) {
  const load = t.units[u.carrying]
  if (load) {
    load.carried = load.gone = false
    load.pos = freeNearby(t, u.pos)
  }
  u.carrying = -1
}
const freeNearby = (t: Tactical, p: number) => sides.map(([dx, dz]) => step(p, dx, dz)).find((q) => q >= 0 && !t.cover.includes(q) && !occupant(t, q)) ?? p

const bite = (t: Tactical, a: Unit, b: Unit) => {
  if (a.hostile || !b.hostile) return
  const list = (t.bites[t.units.indexOf(b)] ??= []), me = t.units.indexOf(a)
  if (!list.includes(me)) list.push(me)
  t.tally.swarm = Math.max(t.tally.swarm, list.length)
}
function shoot(t: Tactical, a: Unit, b: Unit, reaction = false) {
  if (a.role === 'Tick') return detonate(t, a, a.pos, false, `${a.name} goes off`, 4)
  const odds = Math.max(3, chance(t, a, b) - (reaction ? 10 : 0)), roll = rand(t) * 100, hit = roll < odds, melee = a.range === 1
  const graze = !hit && !melee && roll < odds + grazeBand(t, a), low = shelter(t, a.pos, b.pos), swarm = pack(t, a, b)
  const out = melee ? undefined : lineOf(t, a.pos, b.pos), full = damage(t, a, b)
  const dealt = hit || graze ? hurt(t, a, b, graze ? Math.max(1, Math.floor(full / 2)) : full) : 0
  // Whatever stopped it won't stop many more.
  let behind: number | undefined, gone = false
  if (!hit && !graze && low === 25) {
    behind = shield(t, a.pos, b.pos)
    if (behind !== undefined && t.cover.includes(behind) && !t.walls.includes(behind)) {
      t.worn[behind] = (t.worn[behind] ?? 0) + (a.power > 3 ? 2 : 1)
      gone = t.worn[behind] > 2 && !fixed(t, behind)
      if (gone) wreck(t, behind)
    }
  }
  const actor = t.units.indexOf(a), target = t.units.indexOf(b)
  t.cues.push({ kind: 'fire', reaction, attack: melee ? 'melee' : undefined, actor, from: a.pos, to: b.pos, target, hit: hit || graze, graze, down: b.hp <= 0, struck: hit || graze ? (b.armour ? 'plate' : 'body') : low && roll < odds + low ? 'cover' : 'wide', dealt, behind, gone, ...(out && (out[0] !== a.pos || out[1] !== b.pos) ? { out } : {}) })
  bite(t, a, b)
  t.log.push(`${a.name} ${melee ? 'goes for' : 'fires at'} ${b.name} · ${b.hp <= 0 ? 'down' : dealt ? (graze ? 'grazed −' : '−') + dealt : 'missed'}${swarm ? ' · swarm ×' + (swarm + 1) : ''}`)
  if (!a.hostile && !a.unseen) t.tally.shots++
  if (b.role === 'Tick' && !b.hp) detonate(t, a, b.pos, false, `${b.name} goes off`, 4)
  const near = tank(t, b.pos, dealt)
  if (near !== undefined) detonate(t, a, near, false)
}
// A round that hits somebody standing against a fuel tank sometimes finds the tank.
const tank = (t: Tactical, p: number, dealt: number) => (dealt > 3 ? t.field.tanks.find((q) => beside(p, q) && rand(t) < 0.25) : undefined)
// What you came for doesn't break.
const fixed = (t: Tactical, p: number) => t.spots.some((s) => s.pos === p) || t.finds.some((f) => f.pos === p)
function wreck(t: Tactical, p: number) {
  if (t.walls.includes(p) || !t.cover.includes(p)) return
  t.cover = t.cover.filter((q) => q !== p)
  t.field.tanks = t.field.tanks.filter((q) => q !== p)
  t.field.broken.push(p)
}
export const blastTiles = (p: number, radius: number) => fieldCells.filter((q) => distance(p, q) <= radius)
function detonate(t: Tactical, by: Unit, at: number, thrown: boolean, what = '', force = 5) {
  const queue = [at], done = new Set<number>()
  for (const p of queue) {
    if (done.has(p)) continue
    done.add(p)
    const first = p === at, own = thrown && first, tick = !first && t.units.some((u) => u.role === 'Tick' && u.pos === p && !u.hp), power = own && !what ? 4 + t.mods.blast : first ? force : tick ? 4 : 5, radius = 1.5
    const victims: number[] = [], down: number[] = []
    for (const q of blastTiles(p, radius)) {
      if (t.field.tanks.includes(q) && q !== p) queue.push(q)
      const u = occupant(t, q)
      if (!u || u.held) continue
      hurt(t, by, u, power)
      bite(t, by, u)
      victims.push(t.units.indexOf(u))
      if (!u.hp) {
        down.push(t.units.indexOf(u))
        if (u.role === 'Tick') queue.push(q)
      }
    }
    for (const q of blastTiles(p, radius)) if (!fixed(t, q)) wreck(t, q)
    t.cues.push({ kind: 'blast', actor: t.units.indexOf(by), from: by.pos, to: p, grenade: own, victims, down })
    t.log.push(first && what ? what : tick ? 'Another Tick goes off' : own ? `${by.name}’s satchel goes off · ${victims.length} caught` : 'A fuel tank goes up')
  }
}

// ---- Walking ----
function march(t: Tactical, u: Unit, route: number[]) {
  const me = t.units.indexOf(u)
  for (const p of route) {
    if (!u.hostile || spotted(t, u.pos) || spotted(t, p)) t.cues.push({ kind: 'step', actor: me, from: u.pos, to: p })
    u.face = heading(u.pos, p)
    u.pos = p
    if (t.shut.includes(p)) t.shut = t.shut.filter((q) => q !== p)
    if (!u.hostile) {
      updateSight(t)
      if (!t.alarm) {
        const by = living(t, true).find((e) => notices(t, e, p, u))
        if (by) {
          raise(t, `${by.name} has seen ${u.name}. They all know now`)
          return true
        }
      }
    }
    if (t.alarm) for (const w of living(t, !u.hostile)) {
      if (!w.watch || w.suppressed || !chance(t, w, u)) continue
      w.watch--
      shoot(t, w, u, true)
      if (u.hp <= 0) return true
    }
  }
  return false
}

// ---- Orders ----
export type Order =
  | { do: 'move'; to: number }
  | { do: 'shoot' | 'knife' | 'suppress' | 'hack' | 'patch' | 'carry' | 'free' | 'seize' | 'talk'; at: number }
  | { do: 'blast'; to: number }
  | { do: 'watch' | 'hunker' | 'slip' | 'drop' | 'leave' }
  | { do: 'use' | 'take'; to: number }
export const throwRange = 7, hackRange = 8
// Knives work on somebody who hasn't seen you, or who's right in front of you.
export const canKnife = (t: Tactical, u: Unit, e: Unit) => e.hostile && e.hp > 0 && present(e) && beside(u.pos, e.pos) && visible(t, u.pos, e.pos)
export const nearSpots = (t: Tactical, u: Unit) => t.spots.filter((s) => !s.done && beside(u.pos, s.pos))
// Things to pick up, or a sled to drive off.
export const nearFinds = (t: Tactical, u: Unit) => [...t.finds.filter((f) => f.by < 0).map((f) => f.pos), ...(t.extra === 'sled' && !t.finds.length && !t.cleared ? t.spots.filter((s) => !s.done).map((s) => s.pos) : [])].filter((p) => beside(u.pos, p))
export const seizable = (t: Tactical, u: Unit) => living(t, true).filter((e) => e.prize && beside(u.pos, e.pos) && (e.hp * 2 <= e.max || e.suppressed || !e.alert))
export const nearFriend = (t: Tactical, u: Unit) => living(t, true).filter((e) => !!e.friend && e.friend === u.crew && !e.alert && distance(u.pos, e.pos) <= 2.3 && visible(t, u.pos, e.pos))
export const nearHeld = (t: Tactical, u: Unit) => t.units.filter((v) => v.held && beside(u.pos, v.pos))
export const nearFallen = (t: Tactical, u: Unit) => t.units.filter((v) => v !== u && !v.hostile && !v.hp && present(v) && (v.bleeding || v.stable) && distance(u.pos, v.pos) <= 1.5)
export const patchable = (t: Tactical, u: Unit) => t.units.filter((v) => !v.hostile && present(v) && !v.held && !v.prize && !machine(v) && distance(u.pos, v.pos) <= 1.5 && (v.hp > 0 ? v.hp < v.max : v.bleeding > 0 || v.stable))
export const hackable = (t: Tactical, u: Unit) => living(t, true).filter((e) => (e.body === 'drone' || (e.body === 'walker' && e.role !== 'Colossus' && t.mods.keys > 0)) && distance(u.pos, e.pos) <= hackRange && visible(t, u.pos, e.pos))
export const targets = (t: Tactical, u: Unit) => living(t, true).filter((e) => chance(t, u, e) > 0)

// Why an order can't be given, or nothing if it can.
export function refuse(t: Tactical, u: Unit, o: Order): string | undefined {
  if (t.over) return 'It’s over'
  if (!u || u.hostile || u.hp <= 0 || !present(u) || u.held) return 'They can’t'
  if (u.ap < 1) return 'No actions left'
  const e = 'at' in o ? t.units[o.at] : undefined
  switch (o.do) {
    case 'move': return u.suppressed ? 'Pinned down' : o.to !== u.pos && paths(t, u).has(o.to) ? undefined : 'Too far'
    case 'shoot': return u.carrying >= 0 ? 'Hands full' : e?.hostile && chance(t, u, e) ? undefined : 'No shot'
    case 'knife': return u.carrying >= 0 ? 'Hands full' : machine(u) || !e || !canKnife(t, u, e) ? 'Not close enough' : undefined
    case 'watch': return u.carrying >= 0 ? 'Hands full' : undefined
    case 'hunker': return covered(t, u.pos) ? undefined : 'Nothing to get behind'
    case 'slip': return u.trade !== 'ghost' || !u.crew ? 'Ghosts only' : u.uses < 1 ? 'Used up' : undefined
    case 'blast': return u.trade !== 'saboteur' || !u.crew ? 'Saboteurs only' : u.uses < 1 ? 'No satchels left' : distance(u.pos, o.to) <= throwRange && visible(t, u.pos, o.to) && !t.walls.includes(o.to) ? undefined : 'Too far to throw'
    case 'suppress': return u.trade !== 'gunner' || !u.crew ? 'Gunners only' : u.carrying >= 0 ? 'Hands full' : e?.hostile && chance(t, u, e) ? undefined : 'No shot'
    case 'hack': return u.trade !== 'slicer' || !u.crew ? 'Slicers only' : u.uses < 1 ? 'Used up' : e && hackable(t, u).includes(e) ? undefined : 'No machine in reach'
    case 'patch': return u.uses < 1 && u.trade === 'medic' ? 'No bandages left' : e && patchable(t, u).includes(e) && (u.trade === 'medic' || (!e.hp && e.bleeding > 0)) ? undefined : 'Nobody in reach'
    case 'carry': return u.carrying >= 0 ? 'Hands full' : machine(u) || !e || !nearFallen(t, u).includes(e) ? 'Nobody to carry' : undefined
    case 'drop': return u.carrying < 0 ? 'Not carrying anybody' : undefined
    case 'free': return e && nearHeld(t, u).includes(e) ? undefined : 'Too far'
    case 'seize': return u.carrying >= 0 ? 'Hands full' : e && seizable(t, u).includes(e) ? undefined : 'They’d fight you off'
    case 'talk': return e && nearFriend(t, u).includes(e) ? undefined : 'Too far to talk'
    case 'take': return u.carrying >= 0 || u.load ? 'Hands full' : !nearFinds(t, u).includes(o.to) ? 'Too far' : t.extra === 'sled' && u.ap < 2 ? 'Takes both actions' : undefined
    case 'use': return u.carrying >= 0 ? 'Hands full' : t.kind === 'hijack' && t.airing ? 'Already going out' : nearSpots(t, u).some((s) => s.pos === o.to) ? undefined : 'Too far'
    case 'leave': return t.exits.includes(u.pos) && !noWayOut(t) ? undefined : 'Not at the way out'
  }
}
// There's nowhere to go on a defence. You see it out.
export const noWayOut = (t: Tactical) => t.kind === 'defence' || t.kind === 'boarding'

export function act(t: Tactical, u: Unit, o: Order) {
  const no = refuse(t, u, o)
  if (no) return no
  const e = 'at' in o ? t.units[o.at] : undefined
  u.acted = true
  u.guard = false
  // Anything loud has everybody running, unless the workshop's done something about it.
  const loud = (why: string) => {
    if (t.alarm) return
    if (t.hush > 0) t.hush--
    else raise(t, why)
  }
  switch (o.do) {
    case 'move':
      u.ap--
      u.watch = 0
      march(t, u, paths(t, u).get(o.to)!)
      break
    case 'shoot':
      u.ap = 0
      u.unseen = false
      shoot(t, u, e!)
      loud('The shot carries. They all know now')
      break
    case 'knife': {
      u.ap--
      u.unseen = false
      const quiet = !e!.alert, much = quiet ? Math.max(u.knife * 2, e!.armour > 1 ? 6 : 12) : u.knife + pack(t, u, e!)
      const dealt = hurt(t, u, e!, e!.armour > 1 ? Math.min(much, 6) : much)
      t.cues.push({ kind: 'fire', attack: 'melee', actor: t.units.indexOf(u), from: u.pos, to: e!.pos, target: o.at, hit: true, down: e!.hp <= 0, struck: 'body', dealt })
      bite(t, u, e!)
      if (quiet && !e!.hp) t.tally.knives++
      t.log.push(`${u.name} ${e!.hp ? 'cuts' : quiet ? 'quietly takes down' : 'finishes'} ${e!.name}`)
      if (e!.hp && quiet) raise(t, `${e!.name} shouts. They all know now`)
      break
    }
    case 'suppress':
      u.ap = 0
      e!.suppressed = true
      e!.watch = 0
      e!.lock = -1
      bite(t, u, e!)
      t.cues.push({ kind: 'fire', attack: 'suppress', actor: t.units.indexOf(u), from: u.pos, to: e!.pos, target: o.at, hit: false, down: false, struck: 'wide', dealt: 0 })
      t.log.push(`${u.name} pins ${e!.name} down`)
      loud('That was a lot of noise. They all know now')
      break
    case 'blast':
      u.ap = 0
      u.uses--
      t.tally.blasts++
      detonate(t, u, o.to, true)
      raise(t, 'Everybody heard that')
      break
    case 'slip':
      u.ap--
      u.uses--
      u.unseen = true
      t.log.push(`${u.name} is gone. Nobody can see where`)
      break
    case 'hack':
      u.ap = 0
      u.uses--
      Object.assign(e!, { hostile: false, turned: t.round, alert: true, ap: 0, watch: 0, lock: -1, suppressed: false, unseen: false, name: 'Our ' + e!.name })
      t.cues.push({ kind: 'heal', actor: t.units.indexOf(u), target: o.at, label: 'Hacked' })
      t.log.push(`${u.name} turns a machine. It’s ours now`)
      break
    case 'patch':
      u.ap--
      if (u.trade === 'medic') {
        u.uses--
        if (!e!.hp) e!.ap = 0
        e!.hp = Math.min(e!.max, e!.hp + (e!.hp ? 4 : 2) + t.mods.patch)
        e!.stable = false
      } else e!.stable = true
      e!.bleeding = 0
      t.cues.push({ kind: 'heal', actor: t.units.indexOf(u), target: o.at })
      t.log.push(e!.hp ? `${u.name} patches ${e!.name} up` : `${u.name} stops ${e!.name} bleeding`)
      break
    case 'carry':
      u.ap--
      u.watch = 0
      u.carrying = o.at
      e!.carried = e!.gone = true
      if (e!.bleeding) e!.bleeding = Math.max(e!.bleeding, 2)
      t.log.push(`${u.name} picks ${e!.name} up`)
      break
    case 'drop':
      drop(t, u)
      break
    case 'free':
      u.ap--
      e!.held = false
      e!.role = 'Captive'
      e!.ap = 1
      t.log.push(`${e!.name} is loose`)
      break
    case 'watch':
      u.watch = 1
      u.ap = 0
      break
    case 'hunker':
      u.guard = true
      u.ap = 0
      break
    case 'use':
      use(t, u, o.to)
      break
    case 'seize':
      u.ap--
      Object.assign(e!, { hostile: false, hp: 0, stable: true, bleeding: 0, watch: 0, suppressed: false })
      t.log.push(`${u.name} ties ${e!.name} up. ${noWayOut(t) ? 'Hold on to them' : 'They’ll need carrying'}`)
      break
    case 'talk':
      u.ap--
      e!.gone = true
      t.talked = u.crew
      t.log.push(`${u.name} has a quiet word. ${e!.name} puts the rifle down and goes home`)
      break
    case 'take':
      u.ap--
      if (t.extra === 'sled') {
        const spot = t.spots.find((s) => s.pos === o.to)!
        spot.done = spot.gone = true
        t.cover = t.cover.filter((p) => p !== spot.pos && p !== spot.pos + 1)
        t.finds.push({ pos: -1, by: t.units.indexOf(u) })
        u.left = true
        t.log.push(`${u.name} drives a sled off up the road`)
        raise(t, 'Everybody heard that')
      } else {
        t.finds.find((f) => f.pos === o.to)!.by = t.units.indexOf(u)
        u.load = 1
        t.log.push(t.extra === 'minds' ? `${u.name} lifts a rack out. Something in it says thank you` : `${u.name} has got it. Now get it home`)
      }
      break
    case 'leave':
      u.left = true
      if (u.carrying >= 0) Object.assign(t.units[u.carrying], { left: true, carried: false })
      t.log.push(`${u.name} is out`)
  }
  updateSight(t)
  settle(t)
}
function use(t: Tactical, u: Unit, at: number) {
  const spot = t.spots.find((s) => s.pos === at)!
  // A saboteur can set a charge and still have time to run.
  u.ap = u.trade === 'saboteur' && u.crew ? u.ap - 1 : 0
  spot.done = true
  const left = t.spots.filter((s) => !s.done).length
  if (t.kind === 'hijack') {
    t.airing = 1
    raise(t, 'You’re on the air, and they know where from')
  } else if (t.kind === 'strike') {
    t.log.push(left ? 'One clamp’s off. One to go' : 'She’s loose. Up the ramp')
    raise(t, 'The clamp screams all the way down. They all know now')
  } else if (t.kind === 'heist') t.log.push(left ? `${u.name} empties a strongbox. ${left} left` : 'That’s all of it')
  else t.log.push(left ? `${u.name} sets a charge. ${left} to go` : 'The last charge is set. Get out')
}

// Is the job itself done, whatever happens next?
export function achieved(t: Tactical) {
  switch (t.kind) {
    case 'sabotage': case 'core': case 'convoy': case 'strike': return t.spots.every((s) => s.done)
    case 'heist': return t.spots.filter((s) => s.done).length > 1
    case 'prison': return t.units.some((u) => u.role === 'Captive' && u.left)
    case 'assassination': return t.units.some((u) => u.vip && u.hp <= 0)
    case 'hijack': return t.airing > airtime
    case 'defence': return t.round > holdFor && t.units.some((u) => u.freed && u.hp > 0)
    case 'boarding': return t.round > holdFor
  }
}
// It ends when everybody who can stand has gone, or nobody can.
function settle(t: Tactical) {
  if (t.over) return
  if (t.kind === 'defence' && !t.units.some((u) => u.freed && u.hp > 0)) t.over = 'lost'
  else if (noWayOut(t) && achieved(t)) t.over = 'won'
  else if (!ours(t).some((u) => u.crew && !u.turned)) {
    const out = t.units.some((u) => u.left && u.crew)
    t.over = out ? (achieved(t) ? 'won' : 'away') : 'lost'
  }
}

// ---- Their turn ----
const worth = (t: Tactical, e: Unit, u: Unit) => {
  const hurts = damage(t, e, u)
  return (chance(t, e, u) / 100) * (Math.min(hurts, u.hp) + (hurts >= u.hp ? 4 : 0))
}
const bestMark = (t: Tactical, e: Unit) => living(t, false).map((u) => [worth(t, e, u), u] as const).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0])[0]?.[1]
// Somewhere with a good shot that can't be shot back at.
function stance(t: Tactical, e: Unit, routes: Map<number, number[]>, cost: Map<number, number>) {
  const squad = living(t, false).filter((u) => !u.unseen), nerve = (e.body === 'walker' ? 0.3 : 1) * (e.hp * 3 <= e.max ? 1.6 : 0.8)
  const score = (p: number) => {
    const there = { ...e, pos: p }, shot = Math.max(0, ...squad.map((u) => worth(t, there, u)))
    const risk = squad.reduce((n, u) => n + chance(t, u, there) / 100, 0)
    const crowd = living(t, true).filter((v) => v !== e && beside(v.pos, p)).length
    return shot * 1.6 - risk * nerve - crowd * 0.4 - (shot ? 0.05 : 0.45) * (cost.get(p) ?? 30) - (t.field.tanks.some((q) => beside(p, q)) ? 0.5 : 0)
  }
  return [...routes.keys()].map((p) => [score(p), p] as const).sort((a, b) => b[0] - a[0])[0][1]
}
function fight(t: Tactical, e: Unit) {
  const squad = living(t, false).filter((u) => !u.unseen)
  if (!squad.length) return
  // They point somebody out, and then they want to go home.
  if (e.vip || (e.mole && t.round > e.arrived + 2)) return flee(t, e)
  if (e.role === 'Mender' && mend(t, e)) return
  if (e.role === 'Longarm' && brace(t, e)) return
  if (e.role === 'Colossus') mark(t, e, squad)
  const cost = approach(t, squad.map((u) => u.pos))
  if (e.range === 1) {
    if (!e.suppressed) {
      const routes = paths(t, e), to = [...routes.keys()].sort((a, b) => (cost.get(a) ?? 99) - (cost.get(b) ?? 99))[0]
      if (march(t, e, routes.get(to)!)) return
    }
  } else if (!e.suppressed && !(e.role === 'Warden' && bestMark(t, e))) {
    const routes = paths(t, e)
    if (march(t, e, routes.get(stance(t, e, routes, cost))!)) return
  }
  if (e.hp <= 0) return
  const at = bestMark(t, e)
  if (at && e.role === 'Longarm') aimAt(t, e, at)
  else if (at) shoot(t, e, at)
  else if (e.role === 'Warden') e.watch = 1
}
// ---- What the machines do that people don't ----
// It takes a turn to charge. Whoever it's after can see the light on them, and has that long to do something about it.
function aimAt(t: Tactical, e: Unit, u: Unit) {
  e.lock = t.units.indexOf(u)
  t.log.push(`${e.name} is charging. It’s looking at ${u.name}`)
}
function brace(t: Tactical, e: Unit) {
  const u = t.units[e.lock]
  e.lock = -1
  if (!u || u.hp <= 0 || !chance(t, e, u)) return false
  shoot(t, e, u)
  return true
}
const mendable = (t: Tactical, e: Unit) => t.units.filter((v) => v !== e && v.pos !== e.pos && v.hostile && machine(v) && present(v) && (v.hp > 0 ? v.max - v.hp > 1 : e.uses > 0 && v.role !== 'Tick' && v.role !== 'Colossus' && !occupant(t, v.pos)))
function mend(t: Tactical, e: Unit) {
  if (e.suppressed) return false
  const worst = mendable(t, e).sort((a, b) => distance(e.pos, a.pos) - distance(e.pos, b.pos) || a.hp - b.hp)[0]
  if (!worst) return false
  const cost = approach(t, [worst.pos]), routes = paths(t, e)
  const to = [...routes.keys()].filter((p) => p !== worst.pos).sort((a, b) => (cost.get(a) ?? 99) - (cost.get(b) ?? 99))[0]
  if (march(t, e, routes.get(to)!) || e.hp <= 0) return true
  if (distance(e.pos, worst.pos) > 1.5) return true
  const wreck = !worst.hp
  if (wreck) e.uses--
  Object.assign(worst, { hp: wreck ? Math.ceil(worst.max / 2) : Math.min(worst.max, worst.hp + 4), alert: true })
  t.cues.push({ kind: 'heal', actor: t.units.indexOf(e), target: t.units.indexOf(worst), label: wreck ? 'Back up' : 'Mended' })
  t.log.push(wreck ? `${e.name} puts a new mind in ${worst.name}. It gets up` : `${e.name} mends ${worst.name}`)
  return true
}
// Some ground's marked one turn, and hit the next. It goes for wherever there are most of you.
function mark(t: Tactical, e: Unit, squad: Unit[]) {
  const by = t.units.indexOf(e)
  if (e.suppressed || t.strikes.some((s) => s.by === by) || (t.round + by) % 2) return
  const seen = squad.filter((u) => distance(e.pos, u.pos) > 2.6 && distance(e.pos, u.pos) < 15 && visible(t, e.pos, u.pos))
  const at = seen.map((u) => [squad.filter((v) => distance(u.pos, v.pos) <= 1.5).length, u.pos] as const).sort((a, b) => b[0] - a[0])[0]?.[1]
  if (at === undefined) return
  t.strikes.push({ pos: at, by, round: t.round + 1 })
  t.log.push(`${e.name} has marked the ground. Missiles next turn. Get off it`)
}
function strikes(t: Tactical) {
  const due = t.strikes.filter((s) => s.round <= t.round)
  t.strikes = t.strikes.filter((s) => s.round > t.round && t.units[s.by].hp > 0)
  // Take the thing down before they launch, and they don't.
  for (const s of due) if (t.units[s.by].hp > 0) detonate(t, t.units[s.by], s.pos, true, 'The missiles land', 4)
}
function flee(t: Tactical, e: Unit) {
  if (e.suppressed) return void t.log.push(`${e.name} is pinned down`)
  const cost = approach(t, t.entries), routes = paths(t, e)
  const to = [...routes.keys()].sort((a, b) => (cost.get(a) ?? 99) - (cost.get(b) ?? 99))[0]
  if (march(t, e, routes.get(to)!) || e.hp <= 0) return
  if (t.entries.includes(e.pos)) {
    e.gone = true
    t.log.push(`${e.name} has got away`)
  }
}
function patrol(t: Tactical, e: Unit) {
  if (e.route.length > 1) {
    const goal = e.route[e.leg % e.route.length], cost = approach(t, [goal]), routes = paths(t, { ...e, speed: 3 })
    const to = [...routes.keys()].sort((a, b) => (cost.get(a) ?? 99) - (cost.get(b) ?? 99))[0]
    for (const p of routes.get(to)!) {
      march(t, e, [p])
      if (look(t, e)) return
    }
    if (e.pos === goal) {
      e.leg++
      e.face = heading(e.pos, e.route[e.leg % e.route.length])
    }
  } else e.face = [-e.face[1] || 0, e.face[0] || 0]
  look(t, e)
}
function look(t: Tactical, e: Unit) {
  const seen = living(t, false).find((u) => notices(t, e, u.pos, u))
  if (seen) raise(t, `${e.name} has seen ${seen.name}. They all know now`)
  else {
    const body = t.units.find((u) => u.hostile && !u.hp && present(u) && notices(t, e, u.pos))
    if (body) raise(t, `${e.name} has found ${body.name}. They all know now`)
  }
  return t.alarm > 0
}
function reserves(t: Tactical) {
  if (!t.alarm || t.round < t.wave || living(t, true).length > 9 || t.cleared) return
  const many = Math.min(4, 1 + t.waves + (t.threat > 2 ? 1 : 0) + (noWayOut(t) ? 1 : 0))
  for (let i = 0; i < many; i++) t.units.push(recruitFoe(t, freeNear(t, pick(t, t.entries)), { alert: true, arrived: t.round }, Math.floor(t.waves / 2)))
  // Somebody worth catching comes over with the second lot.
  if (t.waves === 1 && t.extra === 'officer') t.units.push(enemy('Captain', freeNear(t, pick(t, t.entries)), { name: 'Boarding officer', prize: true, alert: true, arrived: t.round }))
  if (t.waves === 1 && t.extra === 'informer') t.units.push(enemy('Operator', freeNear(t, pick(t, t.entries)), { name: 'The informer', mole: true, alert: true, arrived: t.round, coat: 0xc8a24a, hp: 5, max: 5 }))
  if (t.waves === 2 && t.kind === 'strike') t.units.push(enemy('Titan', freeNear(t, pick(t, t.entries)), { alert: true, arrived: t.round }))
  t.waves++
  t.wave = t.round + (noWayOut(t) ? 1 : 2)
  t.log.push(`${many} more of them`)
}

export function endTurn(t: Tactical) {
  if (t.over) return
  const quiet = !t.alarm, from = t.log.length
  strikes(t)
  settle(t)
  for (const e of living(t, true)) {
    if (t.over || e.hp <= 0) continue
    e.watch = 0
    if (e.arrived === t.round) continue
    if (e.alert) {
      // On the round it goes up they're still working out where you are.
      if (!(quiet && t.alarm)) fight(t, e)
    } else patrol(t, e)
    updateSight(t)
    settle(t)
  }
  // Whoever's down hasn't got long.
  for (const u of t.units) if (!u.hp && u.bleeding > 0 && !u.carried && !u.left) {
    u.bleeding--
    if (!u.bleeding) t.log.push(`${u.name} is dead`)
  }
  if (t.over) return
  const until = airtime + (t.extra === 'air' ? 2 : 0)
  if (t.airing && t.airing <= until) {
    const by = ours(t).some((u) => u.crew && distance(u.pos, t.spots[0].pos) <= 3)
    if (by) t.airing++
    t.log.push(!by ? 'Nobody’s at the console. It’s gone quiet' : t.airing > until ? 'That’s all of it. Everybody heard' : t.airing > airtime ? (t.airing === airtime + 1 ? 'The message is out. Go, or say the rest' : 'Still talking · 1 more') : `On the air · ${airtime + 1 - t.airing} more`)
  }
  if (t.kind === 'convoy' && !t.spots.every((s) => s.done) && t.round >= (t.alarm ? Math.min(trucksLeave, t.alarm + 6) : trucksLeave)) {
    if (!t.cleared) {
      t.cleared = true
      t.log.push('The convoy’s moving. Whatever’s left has gone')
    }
  }
  reserves(t)
  t.round++
  t.bites = {}
  for (const e of living(t, true)) e.suppressed = false
  for (const u of living(t, false)) Object.assign(u, { ap: 2, watch: 0, guard: false, unseen: false, acted: false })
  updateSight(t)
  settle(t)
  if (t.log.length === from) t.log.push(t.alarm ? 'They hold' : 'Still quiet')
  const first = t.units.findIndex((u) => !u.hostile && u.hp > 0 && present(u) && !u.held)
  if (!ours(t).includes(t.units[t.selected])) t.selected = Math.max(0, first)
}
// How long the trucks have left.
export const convoyLeft = (t: Tactical) => Math.max(0, (t.alarm ? Math.min(trucksLeave, t.alarm + 6) : trucksLeave) - t.round + 1)

// What the rest of the campaign needs to know.
export type Outcome = { verdict: Verdict; done: boolean; fighters: { name: string; hp: number; max: number; fate: 'home' | 'dead' | 'taken'; kills: number }[]; extra: number; talked: string; shot: string; freed: string[]; loose: number; loot: number; loud: number; tally: Tactical['tally'] }
// How much of the something extra you came away with.
export function bonus(t: Tactical) {
  const out = (u?: Unit) => !!u && (u.left || (noWayOut(t) && t.over === 'won'))
  switch (t.extra) {
    case undefined: return 0
    case 'air': return Number(t.airing > airtime + 2)
    case 'informer': return Number(t.units.some((u) => u.mole && !u.hp))
    case 'alive': case 'officer': return Number(t.units.some((u) => u.prize && !u.hostile && out(u)))
    default: return t.finds.filter((f) => out(t.units[f.by])).length
  }
}
export function outcome(t: Tactical): Outcome {
  const done = achieved(t), held = noWayOut(t) && t.over === 'won'
  return {
    verdict: t.over ?? 'away', done, extra: bonus(t), talked: t.talked, shot: t.units.find((u) => u.friend && u.hostile && !u.hp)?.friend ?? '',
    fighters: t.units.filter((u) => u.crew && u.role === 'Fighter').map((u) => {
      const back = u.left || (held && (u.hp > 0 || u.bleeding > 0 || u.stable))
      return { name: u.crew, hp: u.hp, max: u.max, kills: u.kills, fate: back ? 'home' : u.hp > 0 || u.stable || u.bleeding > 0 ? 'taken' : 'dead' }
    }),
    freed: t.units.filter((u) => u.role === 'Captive' && u.crew && u.left).map((u) => u.crew),
    loose: t.units.filter((u) => u.role === 'Captive' && !u.crew && (u.left || (u.freed && u.hp > 0))).length,
    loot: t.kind === 'heist' ? t.spots.filter((s) => s.done).length : 0,
    loud: t.alarm ? Math.min(8, t.round - t.alarm + 1) : 0,
    tally: t.tally,
  }
}
export { people, profiles, trades }
