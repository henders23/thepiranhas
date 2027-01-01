import { rand } from './tactics.ts'
import type { RoomId } from './campaign.ts'

// Two ships, a round at a time. You can see what they're about to do, and there are no dice in what happens next, so the
// screen can show how a round will turn out before you commit to it. The only thing that's rolled is what they'll do after.
export type Hunter = 'picket' | 'hunter' | 'cutter' | 'cruiser'
export type Station = 'helm' | 'guns' | 'core' | 'mend'
export type Part = 'hull' | 'engines' | 'guns' | 'clamps' | 'escort'
export type Helm = 'run' | 'weave' | 'pass'
export type Core = 'hide' | 'jam'
// What they'll do with a round. `room` is who they're shooting at.
export type Move = { do: 'close' | 'fire' | 'clamp' | 'board' | 'away' | 'call'; room?: RoomId }
export type Hand = { name: string; good: Station[]; rank: number }
export type Berth = { level: number; on: boolean; hurt: boolean; shut: boolean }
export type Verdict = 'away' | 'crippled' | 'boarded' | 'reported'
export type Event =
  | { kind: 'shot'; by: 'us' | 'them'; at: Part | RoomId; hits: number; missed: number; broke?: boolean; crew?: string; hurt?: number }
  | { kind: 'swarm'; at: Part; by: Station[]; harm: number; broke: boolean }
  | { kind: 'move'; from: number; to: number }
  | { kind: 'clamp'; on: number; missed: number }
  | { kind: 'cut'; n: number }
  | { kind: 'mend'; room: RoomId }
  | { kind: 'call'; n: number; jammed: boolean }
  | { kind: 'echo' }

export const gaps = ['Clamped', 'Close', 'Near', 'Far', 'Gone']
export const gone = 4, callsNeeded = 3, mostPower = 4, patience = 8, wrecked = 2
export const hunters: Record<Hunter, { name: string; brief: string; hull: number; pace: number; shots: number; parts: Partial<Record<Part, number>> }> = {
  picket: { name: 'A picket', brief: 'It’s small, and it isn’t here to fight. If it gets away, or gets its message out, everybody will know where we are.', hull: 17, pace: 5, shots: 2, parts: { engines: 6, guns: 4 } },
  hunter: { name: 'A hunter', brief: 'It’s faster than us, and it wants to clamp on. Slow it down and get away, or take it apart.', hull: 25, pace: 7, shots: 3, parts: { engines: 9, guns: 7, clamps: 6 } },
  cutter: { name: 'A boarding cutter', brief: 'It’s full of marines, and it’s brought a hunter to keep our heads down.', hull: 28, pace: 7, shots: 3, parts: { engines: 9, guns: 6, clamps: 7, escort: 7 } },
  cruiser: { name: 'Stroud’s cruiser', brief: 'We can’t hurt that. We can only get past it.', hull: 300, pace: 7, shots: 4, parts: { engines: 12, guns: 12 } },
}
export const partNames: Record<Part, string> = { hull: 'Hull', engines: 'Engines', guns: 'Guns', clamps: 'Clamps', escort: 'The other hunter' }
export const stations: Record<Station, { name: string; system: string; room: RoomId; trades: string[]; suits: string }> = {
  helm: { name: 'Helm', system: 'Engines', room: 'comms', trades: ['ghost'], suits: 'Ghosts fly well' },
  guns: { name: 'Guns', system: 'Guns', room: 'hangar', trades: ['gunner'], suits: 'Gunners shoot well' },
  core: { name: 'Stealth core', system: 'Core', room: 'stealth', trades: ['slicer'], suits: 'Slicers jam well' },
  mend: { name: 'Damage control', system: 'Repairs', room: 'reactor', trades: ['saboteur', 'medic'], suits: 'Saboteurs and Medics keep things running' },
}
export const stationList = Object.keys(stations) as Station[]
// What a room's good for in a fight, if you leave it on.
export const aboard: Partial<Record<RoomId, string>> = {
  medbay: 'Anybody hit loses 2 less health', comms: 'Shows what they’ll do after this', workshop: 'Repairs count 1 higher', stealth: 'The core counts 1 higher for each level',
}
export type Fight = ReturnType<typeof engage>
export type Start = { kind: Hunter; seed: number; threat: number; reactor: number; rooms: Record<RoomId, { level: number; on: boolean; hurt?: boolean }>; dark?: boolean; hull: number; gap: number; hands: Hand[]; pointGuns: boolean; echo: boolean }

export function engage(s: Start) {
  const k = hunters[s.kind], tough = s.threat
  const f = {
    kind: s.kind, seed: s.seed, round: 1, gap: s.gap, reactor: s.reactor, hull: s.hull, hands: s.hands, pointGuns: s.pointGuns, echo: s.echo, echoing: false,
    rooms: Object.fromEntries(Object.entries(s.rooms).map(([id, r]) => [id, { level: r.level, on: r.on && r.level > 0 && !r.hurt && !(s.dark && id !== 'stealth' && id !== 'reactor'), hurt: !!r.hurt, shut: false }])) as Record<RoomId, Berth>,
    crew: { helm: '', guns: '', core: '', mend: '' } as Record<Station, string>,
    power: { helm: 0, guns: 0, core: 0, mend: 0 } as Record<Station, number>,
    helm: 'run' as Helm, core: 'hide' as Core, mend: undefined as RoomId | undefined, mark: (s.kind === 'picket' ? 'hull' : 'engines') as Part,
    parts: { hull: k.hull + tough * 4, ...k.parts } as Partial<Record<Part, number>>, whole: { hull: k.hull + tough * 4, ...k.parts } as Partial<Record<Part, number>>,
    pace: k.pace + Math.ceil(tough / 2), shots: k.shots + tough,
    plan: [] as Move[],
    // How many of their clamps are on us, and how far they've got with telling somebody.
    held: 0, calls: 0,
    pain: {} as Record<string, number>,
    tally: { hits: 0, swarm: 0 },
    over: undefined as Verdict | undefined,
  }
  f.plan = [nextMove(f, f.gap), nextMove(f, f.gap)]
  // Everybody goes where they're best, and the power's shared out.
  for (const st of stationList) {
    const free = s.hands.filter((h) => !Object.values(f.crew).includes(h.name))
    f.crew[st] = [...free].sort((a, b) => Number(b.good.includes(st)) * 9 + b.rank - Number(a.good.includes(st)) * 9 - a.rank)[0]?.name ?? ''
  }
  for (const st of ['helm', 'guns', 'core', 'helm', 'guns', 'core', 'mend'] as Station[]) if (spare(f) > 0) f.power[st]++
  return f
}

// ---- Looking things up ----
export const poolOf = (f: Fight) => Math.max(1, f.reactor - (f.rooms.reactor.hurt ? 2 : 0) - (Object.keys(f.rooms) as RoomId[]).reduce((n, id) => n + (id !== 'reactor' && f.rooms[id].on && !f.rooms[id].hurt ? f.rooms[id].level : 0), 0))
export const spare = (f: Fight) => poolOf(f) - stationList.reduce((n, s) => n + f.power[s], 0)
export const most = (f: Fight, s: Station) => (f.rooms[stations[s].room].hurt ? 2 : mostPower)
const running = (f: Fight, id: RoomId) => f.rooms[id].on && !f.rooms[id].hurt
// One for being there, one for being the right person, and one for having done it before.
export function skill(f: Fight, s: Station) {
  const h = f.hands.find((v) => v.name === f.crew[s])
  return h ? 1 + Number(h.good.includes(s)) + Number(h.rank > 1) : 0
}
// What a station's worth this round. With no power it's worth nothing, whoever's sitting there.
export const worth = (f: Fight, s: Station) => (f.power[s] ? f.power[s] + skill(f, s) + (s === 'mend' && running(f, 'workshop') ? 1 : 0) + (s === 'core' && running(f, 'stealth') ? f.rooms.stealth.level : 0) : 0)
const chasing = (f: Fight) => f.kind === 'picket'
const left = (f: Fight, p: Part) => f.parts[p] ?? 0
// Stay too long and somebody else's guns join in. A picket just gets further ahead.
export const lateBy = (f: Fight) => Math.max(0, f.round - patience)
export function theirPace(f: Fight, m = f.plan[0]) {
  const lost = Math.floor((4 * ((f.whole.engines ?? 0) - left(f, 'engines'))) / (f.whole.engines ?? 1)), late = chasing(f) ? lateBy(f) : 0
  return Math.max(0, f.pace - lost - (left(f, 'engines') ? 0 : 2) + late + (m.do === 'close' || m.do === 'away' ? 1 : m.do === 'call' ? -1 : 0))
}
export function theirShots(f: Fight) {
  const g = left(f, 'guns'), whole = f.whole.guns ?? 1
  return (g ? Math.max(1, Math.ceil((f.shots * g) / whole)) : 0) + (left(f, 'escort') ? 1 : 0) + (chasing(f) ? 0 : lateBy(f))
}
export const dodge = (f: Fight) => (f.core === 'hide' ? Math.floor(worth(f, 'core') / 2) : 0) + (f.helm === 'weave' ? Math.floor(worth(f, 'helm') / 2) : 0) + (f.gap > 2 ? 1 : 0)
export function harmOf(f: Fight): { by: Station[]; harm: number } {
  const by: Station[] = []
  let harm = 0
  if (f.power.guns) by.push('guns'), (harm += Math.max(1, Math.floor(worth(f, 'guns') / 2) + (f.gap < 2 ? 1 : f.gap > 2 ? -1 : 0) + (f.pointGuns ? 1 : 0)))
  if (f.core === 'jam' && f.power.core) harm += Math.max(1, by.length) + Number(worth(f, 'core') > 5), by.push('core')
  if (f.helm === 'pass' && f.power.helm) harm += Math.max(1, by.length), by.push('helm')
  return { by, harm }
}
export const mendable = (f: Fight) => (Object.keys(f.rooms) as RoomId[]).filter((id) => f.rooms[id].hurt)
// Station rooms first, then whatever's biggest.
const urgent = (f: Fight) => [...mendable(f)].sort((a, b) => Number(b === f.mend) * 99 + Number(stationList.some((s) => stations[s].room === b)) * 9 + f.rooms[b].level - (Number(a === f.mend) * 99 + Number(stationList.some((s) => stations[s].room === a)) * 9 + f.rooms[a].level))

// ---- Giving orders ----
export function give(f: Fight, s: Station, by: number) {
  if (by > 0 && f.power[s] >= most(f, s)) return f.rooms[stations[s].room].hurt ? 'It’s damaged. Two’s all it’ll take' : 'It won’t take any more'
  if (by > 0 && spare(f) < 1) return 'No power left. Shut a room, or take it from somewhere else'
  if (by < 0 && !f.power[s]) return 'There’s nothing there to take'
  f.power[s] += by
}
export function shut(f: Fight, id: RoomId) {
  const r = f.rooms[id]
  if (!r.level || id === 'reactor' || r.hurt) return 'Nothing to switch'
  r.on = !r.on
  if (!r.on) r.shut = true
  settlePower(f)
}
export function post(f: Fight, s: Station, name: string) {
  const was = stationList.find((v) => f.crew[v] === name)
  if (was) f.crew[was] = f.crew[s]
  f.crew[s] = name
}
export function echo(f: Fight) {
  if (!f.echo) return 'No echo left'
  f.echoing = !f.echoing
}
// Take power off whoever's got most of it until it fits.
function settlePower(f: Fight) {
  for (const s of stationList) f.power[s] = Math.min(f.power[s], most(f, s))
  while (spare(f) < 0) f.power[[...stationList].sort((a, b) => f.power[b] - f.power[a])[0]]--
}

// ---- What they do ----
function nextMove(f: Pick<Fight, 'seed' | 'kind' | 'rooms' | 'parts' | 'held'>, gap: number): Move {
  const seen = (Object.keys(f.rooms) as RoomId[]).filter((id) => f.rooms[id].level || stationList.some((s) => stations[s].room === id)), roll = rand(f)
  const whole = seen.filter((id) => !f.rooms[id].hurt), room = (whole.length ? whole : seen)[Math.floor(rand(f) * (whole.length || seen.length))]
  if (f.kind === 'picket') return roll < 0.34 ? { do: 'call' } : roll < 0.6 ? { do: 'away' } : f.parts.guns ? { do: 'fire', room } : { do: 'away' }
  if (f.held) return { do: 'board' }
  if (gap < 2 && f.parts.clamps) return roll < 0.7 ? { do: 'clamp' } : { do: 'fire', room }
  return roll < (gap > 2 ? 0.6 : 0.42) ? { do: 'close' } : { do: 'fire', room }
}

// ---- A round, all at once ----
export function resolve(f: Fight): Event[] {
  if (f.over) return []
  const events: Event[] = [], m = f.plan[0], was = f.gap, pace = theirPace(f), shots = theirShots(f), dodged = dodge(f), { by, harm } = harmOf(f), held = f.held, drive = worth(f, 'helm'), clamps = left(f, 'clamps')
  // Us, going for one part of them.
  if (harm && left(f, f.mark)) {
    f.parts[f.mark] = Math.max(0, left(f, f.mark) - harm)
    if (by.length > 1) f.tally.swarm++
    events.push({ kind: 'swarm', at: f.mark, by, harm, broke: !f.parts[f.mark] })
  }
  // The distance. Clamped on, nobody's going anywhere.
  if (!held) {
    const fly = f.helm === 'run' ? drive : f.helm === 'weave' ? Math.floor(drive / 2) : 0
    if (chasing(f)) f.gap += f.helm === 'pass' ? -1 : -Math.sign(fly - pace)
    else if (f.helm === 'pass') f.gap--
    else f.gap += Math.sign(fly - pace)
    f.gap = Math.max(1, Math.min(gone, f.gap))
    if (f.gap !== was) events.push({ kind: 'move', from: was, to: f.gap })
  }
  // Them.
  if (m.do === 'fire') {
    const room = m.room!, r = f.rooms[room], fooled = f.echoing && f.echo
    if (fooled) events.push({ kind: 'echo' })
    const hits = fooled ? 0 : Math.max(0, shots - dodged), on = stationList.find((s) => stations[s].room === room && f.crew[s]), who = on && hits ? f.crew[on] : undefined
    const hurt = who ? Math.max(1, 2 + hits - (running(f, 'medbay') ? 2 : 0)) : undefined
    const broke = hits > 0 && !r.hurt
    // The first one through takes out the room. The rest go into the ship.
    if (hits) f.hull = Math.max(Math.min(f.hull, wrecked), f.hull - (hits - Number(broke)))
    if (broke) r.hurt = true
    if (who) f.pain[who] = (f.pain[who] ?? 0) + hurt!
    f.tally.hits += hits
    events.push({ kind: 'shot', by: 'them', at: room, hits, missed: shots - hits, broke, crew: who, hurt })
  }
  if (f.echoing) f.echo = f.echoing = false
  if (m.do === 'clamp') {
    const n = f.gap > 1 ? 0 : Math.max(0, Math.ceil(clamps / 2.4) - Number(f.helm === 'weave' && drive > 3) - Number(f.pointGuns))
    f.held = n
    events.push({ kind: 'clamp', on: n, missed: Math.ceil(clamps / 2.4) - n })
  }
  if (m.do === 'call') {
    const jammed = f.core === 'jam' && f.power.core > 0
    if (!jammed) f.calls++
    events.push({ kind: 'call', n: f.calls, jammed })
  }
  // Damage control cuts whatever's holding us, or mends a room. Two if they're good.
  const d = worth(f, 'mend')
  if (held) {
    const n = Math.min(held, Math.floor(d / 2) + Number(f.helm === 'run' && drive > pace))
    f.held -= n
    if (n) events.push({ kind: 'cut', n })
  } else for (const room of urgent(f).slice(0, d > 5 ? 2 : d > 2 ? 1 : 0)) {
    f.rooms[room].hurt = false
    events.push({ kind: 'mend', room })
  }
  if (f.mend && !f.rooms[f.mend].hurt) f.mend = undefined
  settlePower(f)
  // Is that it?
  if (!left(f, 'hull')) f.over = 'crippled'
  else if (f.kind === 'picket' && (f.gap === gone || f.calls >= callsNeeded)) f.over = 'reported'
  else if (held && f.held) f.over = 'boarded'
  else if (f.gap === gone) f.over = 'away'
  // They'd rather have the ship than sink it. With nothing left to stop them, they come and take it.
  else if (f.hull <= wrecked) chasing(f) ? (f.over = 'reported') : ((f.held = 3), (f.over = 'boarded'))
  if (!left(f, f.mark)) f.mark = 'hull'
  f.round++
  // They mostly stick to what they said, unless it's stopped making sense.
  const next = f.plan[1]
  f.plan = [f.held ? { do: 'board' } : next.do === 'board' || (next.do === 'clamp' && (f.gap > 1 || !left(f, 'clamps'))) || (next.do === 'fire' && !theirShots(f)) ? { do: chasing(f) ? 'away' : 'close' } : next, nextMove(f, f.gap)]
  return events
}
// How this round will go, if you leave everything as it is.
export function foresee(f: Fight) {
  const then = structuredClone(f)
  return { events: resolve(then), then }
}
