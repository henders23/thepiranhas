import { people, person, traits, trades, type Trait } from './people.ts'
import { noMods, rand, sites, type Extra, type Fighter, type Kind, type Mission, type Mods, type Outcome, type Twist } from './tactics.ts'
import { ways, type Way } from './battlefield.ts'
import { beats } from './story.ts'
import { engage, stationList, stations, type Fight, type Hand, type Hunter, type Station } from './fight.ts'
import { governors, places, type Facility } from './world.ts'

// The war as a whole, a week at a time. Everything here is plain data, so a save is just the state written down.

export type Stance = 'low' | 'recruit' | 'sabotage' | 'rise'
export const stances: Record<Stance, [string, string]> = {
  low: ['Lie low', 'Hidden and safe. Sends you a little money'],
  recruit: ['Recruit', 'Grows stronger, and easier to find'],
  sabotage: ['Sabotage', 'Weakens the garrison and slows the Lattice'],
  rise: ['Rise up', 'Breaks the Concord’s grip, at a cost'],
}
export type Cell = { strength: number; secrecy: number; loyalty: number; stance: Stance; leader: string; weeks: number }
export type Region = { id: string; grip: number; unrest: number; garrison: number; has: Facility[]; lost: [Facility, number][]; governor: string; cell?: Cell }
export type Member = { name: string; rank: number; xp: number; trait: Trait; hurt: number; kills: number; jobs: number; scars: number; shaken: number; busy: string; bonds: Record<string, number> }
export type Op = { id: number; kind: Kind; region: string; threat: number; weeks: number; supplies: number; intel: number; governor?: string; captives?: string[]; turned: boolean; twist?: Twist; scouted?: boolean; way?: Way; message?: Message; story?: string; clamps?: number; posts?: string[] }
// What you say when you've got the console.
export type Message = 'anger' | 'call' | 'truth'
export const messages: Record<Message, [string, string]> = {
  anger: ['Read out the names', 'The ones who died on dock seven. Unrest +20 here, +6 next door'],
  call: ['Tell them where to find us', 'Unrest +8. Cells here and next door get +1 strength, and somebody comes looking for you'],
  truth: ['Tell them what the Lattice is', 'Unrest +14 here, +10 next door. Technicians walk out, and the Lattice drops 2'],
}
export type RoomId = 'workshop' | 'lab' | 'medbay' | 'training' | 'comms' | 'stealth' | 'hangar' | 'reactor'
// A room that's hurt does nothing until it's mended. One that's dark does nothing until the week's out.
export type Room = { level: number; on: boolean; hurt?: boolean; dark?: boolean }
export type Note = { tone: 'good' | 'bad' | 'plain'; text: string; region?: string }
export type Ending = 'free' | 'ship' | 'lattice' | 'spent'
export type Campaign = ReturnType<typeof begin>

export const rooms: Record<RoomId, { name: string; does: string; levels: [string, string, string] }> = {
  hangar: { name: 'Hangar', does: 'How many you can land', levels: ['Four to a squad', 'Five to a squad', 'Six to a squad'] },
  medbay: { name: 'Medbay', does: 'Gets people back on their feet', levels: ['Heals 5 a week', 'Heals 8 a week', 'Heals 11 a week, and scars don’t hurt'] },
  comms: { name: 'Comms', does: 'Finds you work', levels: ['Three jobs a week', 'Four jobs, +3 intel a week', 'Five jobs, +6 intel a week'] },
  lab: { name: 'Lab', does: 'Takes their technology apart', levels: ['Research at 2 a week', 'Research at 3 a week', 'Research at 5 a week'] },
  workshop: { name: 'Workshop', does: 'Makes better kit than it looks', levels: ['+1 health for everybody', '+1 satchel or hack each', '+1 damage on every gun'] },
  training: { name: 'Training deck', does: 'For your people, and other people’s', levels: ['Idle crew learn 6 a week', 'Learn 10, and train cells twice as well', 'Learn 15, and recruits start as Biters'] },
  stealth: { name: 'Stealth core', does: 'Hides the ship in the wreckage', levels: ['Signature fades 5 faster', 'Fades 10 faster', 'Fades 16 faster'] },
  reactor: { name: 'Reactor', does: 'Runs the rest', levels: ['7 power', '10 power', '14 power'] },
}
export const roomCost = [45, 80, 130]
const power = [4, 7, 10, 14]

// Everything you learn comes from somebody. In four of the five branches, the deeper end stays shut until you bring the
// right thing home. The last two arrive with the ending and the missions before it.
export type Branch = 'dock' | 'concord' | 'synth' | 'krell' | 'people'
export const branches: Record<Branch, { name: string; from: string; key?: string; got?: string }> = {
  dock: { name: 'Dockyard', from: 'What a shipyard knows already' },
  concord: { name: 'Concord', from: 'Taken off their soldiers', key: 'An officer’s case. Every convoy carries one', got: 'We’ve got one of their officers’ cases' },
  synth: { name: 'Synth', from: 'Taught by the ones who got out', key: 'A mind, carried out of a Lattice works', got: 'The ones we carried out are teaching us' },
  krell: { name: 'Krell', from: 'Out of the wrecks you hide in', key: 'Something from the dead flagship. You’ll only go that deep if they come for the ship', got: 'We’ve got the flagship’s flight recorder' },
  people: { name: 'Movement', from: 'From everybody else', key: 'Three cells at 6 loyalty', got: 'Three cells trust us with their lives' },
}
export type Tech = { id: string; name: string; does: string; cost: number; branch: Branch; deep?: boolean; needs?: string; mods?: Partial<Mods> }
export const techs: Tech[] = [
  { id: 'silencers', branch: 'dock', name: 'Baffled barrels', does: 'The first shot of each job doesn’t raise the alarm', cost: 4, mods: { quiet: 1 } },
  { id: 'burst', branch: 'dock', name: 'Split rounds', does: 'Near misses graze from 8 further out', cost: 4, mods: { graze: 8 } },
  { id: 'thermite', branch: 'dock', name: 'Thermite', does: 'Satchels do 2 more damage', cost: 4, mods: { blast: 2 } },
  { id: 'silence', branch: 'dock', name: 'Dead silence', does: 'A second quiet shot on each job', cost: 8, needs: 'silencers', mods: { quiet: 1 } },
  { id: 'hollow', branch: 'dock', name: 'Heavy loads', does: '+1 damage on every gun', cost: 9, needs: 'burst', mods: { power: 1 } },
  { id: 'plates', branch: 'concord', name: 'Scavenged plate', does: '+2 health for everybody', cost: 5, mods: { health: 2 } },
  { id: 'optics', branch: 'concord', name: 'Stolen optics', does: '+5 aim', cost: 5, mods: { aim: 5 } },
  { id: 'servos', branch: 'concord', deep: true, name: 'Leg servos', does: '+1 tile a move', cost: 7, needs: 'plates', mods: { speed: 1 } },
  { id: 'piercing', branch: 'concord', deep: true, name: 'Core drills', does: 'Cover counts 10 less, and armour 1 less', cost: 8, needs: 'optics', mods: { pierce: 10 } },
  { id: 'keys', branch: 'concord', deep: true, name: 'Walker keys', does: 'Slicers can take over walkers', cost: 7, needs: 'servos', mods: { keys: 1 } },
  { id: 'point', branch: 'concord', deep: true, name: 'Point guns', does: 'A second gun on the ship. It hits harder, and knocks off a clamp', cost: 6 },
  { id: 'pack', branch: 'synth', name: 'Pack signals', does: 'Swarm gives +3 more aim for each fighter', cost: 5, mods: { swarm: 1 } },
  { id: 'cipher', branch: 'synth', name: 'Concord ciphers', does: '+4 intel a week', cost: 5 },
  { id: 'listen', branch: 'synth', deep: true, name: 'Listening in', does: 'You hear about a patrol a week before it finds you', cost: 6 },
  { id: 'spoof', branch: 'synth', deep: true, name: 'Lattice spoofing', does: 'The Lattice grows by 1.5 less a week', cost: 9, needs: 'cipher' },
  { id: 'skin', branch: 'krell', name: 'Debris skin', does: 'Signature fades 6 faster', cost: 6 },
  { id: 'stims', branch: 'krell', name: 'Combat stims', does: 'Medics heal 2 more', cost: 4, mods: { patch: 2 } },
  { id: 'shell', branch: 'krell', deep: true, name: 'Shell plating', does: 'The ship can take 3 more hull damage', cost: 7 },
  { id: 'cold', branch: 'krell', deep: true, name: 'Cold drive', does: 'Running costs 1 hull and a tenth of the supplies, and they lose the trail', cost: 8, needs: 'skin' },
  { id: 'echo', branch: 'krell', deep: true, name: 'Ghost echo', does: 'One decoy in each ship fight. They shoot at that instead', cost: 5 },
  { id: 'presses', branch: 'people', name: 'Printing presses', does: 'Unrest grows by 1 a week wherever you have a cell', cost: 4 },
  { id: 'drops', branch: 'people', deep: true, name: 'Dead drops', does: 'Cells lose secrecy half as fast', cost: 5 },
  { id: 'radio', branch: 'people', deep: true, name: 'Radio Piranha', does: 'What you say on a hijacked signal carries one region further', cost: 8, needs: 'presses' },
]
export const ranks = ['Fry', 'Biter', 'Hunter', 'Redbelly', 'Old Teeth']
export const steps = [30, 80, 150, 240]
export const upkeep = 3

const clamp = (n: number, a = 0, b = 100) => Math.max(a, Math.min(b, n))
const pick = <V>(c: { seed: number }, list: readonly V[]) => list[Math.floor(rand(c) * list.length)]
const newMember = (c: { seed: number }, name: string): Member => ({ name, rank: 0, xp: 0, trait: pick(c, Object.keys(traits) as Trait[]), hurt: 0, kills: 0, jobs: 0, scars: 0, shaken: 0, busy: '', bonds: {} })

export function begin(seed = Date.now() | 0, easy = 0) {
  const c = {
    version: 3, seed, week: 1, easy,
    supplies: 110, intel: 30, hull: 10, signature: 10, lattice: 8,
    crew: [] as Member[], pool: [] as Member[], dead: [] as { name: string; week: number; how: string }[], taken: [] as { member: Member; region: string }[],
    regions: Object.entries(places).map(([id, p]): Region => ({ id, grip: p.grip, unrest: p.unrest, garrison: p.garrison, has: [...p.has], lost: [], governor: p.governor ?? '' })),
    rooms: { hangar: { level: 1, on: true }, medbay: { level: 1, on: true }, comms: { level: 1, on: true }, lab: { level: 1, on: true }, workshop: { level: 0, on: true }, training: { level: 0, on: true }, stealth: { level: 0, on: true }, reactor: { level: 1, on: true } } as Record<RoomId, Room>,
    known: [] as string[], studying: '', progress: 0,
    ops: [] as Op[], nextOp: 1, jobs: 0,
    // What they've seen you do. It fades, but not fast.
    habits: { blast: 0, quiet: 0, range: 0 },
    founded: false,
    dilemma: undefined as { id: string; region: string; who: string } | undefined,
    // Who's found the ship, if anybody has, and who's about to.
    patrol: undefined as { kind: Hunter; warned?: boolean } | undefined,
    due: undefined as Hunter | undefined,
    // They're aboard, and it hasn't been fought out yet.
    boarded: undefined as { clamps: number; posts: string[] } | undefined,
    // The last week somebody found us, and how often Stroud has come in person.
    lastSeen: 0, stroud: 0,
    // How many regions rose when you gave the word. Zero until you do.
    rising: 0,
    notes: [] as Note[], history: [] as { week: number; grip: number; lattice: number }[],
    ending: undefined as Ending | undefined,
    met: [] as string[],
    // The strike comes first. Everything else starts after it.
    opening: true,
    // Scenes waiting to be read, the story jobs that are done, and when to offer the next one.
    story: { queue: [] as { id: string; region: string }[], done: [] as string[], offered: [] as string[], again: 0 },
    tally: { jobs: 0, sabotage: 0, prison: 0 },
    minds: 0, captured: [] as string[],
    // Everything's scouted for free up to this week.
    tipped: 0,
    // Which branches have been opened up by something you did.
    opened: ['dock'] as Branch[],
    later: [] as { id: string; week: number; region: string }[],
  }
  for (const name of ['Doyle', 'Crake', 'Baptiste', 'Lune', 'Crossing']) c.crew.push(newMember(c, name))
  const cairns = region(c as never, 'cairns')
  cairns.cell = { strength: 2, secrecy: 6, loyalty: 6, stance: 'recruit', leader: '', weeks: 0 }
  restock(c)
  freshOps(c)
  return c
}

// ---- Looking things up ----
export const region = (c: { regions: Region[] }, id: string) => c.regions.find((r) => r.id === id)!
export const level = (c: Campaign, id: RoomId) => (c.rooms[id].on && !c.rooms[id].hurt && !c.rooms[id].dark ? c.rooms[id].level : 0)
export const powerUsed = (c: Campaign) => (Object.keys(c.rooms) as RoomId[]).reduce((n, id) => n + (id === 'reactor' || !c.rooms[id].on ? 0 : c.rooms[id].level), 0)
export const powerOf = (c: Campaign) => power[c.rooms.reactor.level] - (c.rooms.reactor.hurt ? 2 : 0)
export const squadSize = (c: Campaign) => 3 + Math.max(1, level(c, 'hangar'))
export const healthOf = (c: Campaign, m: Member) => trades[person(m.name).trade].hp + m.rank + modsOf(c).health + (m.trait === 'tough' ? 2 : 0)
export const fit = (c: Campaign, m: Member) => !m.busy && m.hurt < healthOf(c, m) * 0.5
export const cells = (c: Campaign) => c.regions.filter((r) => r.cell)
export const factories = (c: Campaign) => c.regions.filter((r) => r.has.includes('factory')).length
export const alive = (c: Campaign, id: string) => c.regions.some((r) => r.governor === id)
export const free = (r: Region) => r.grip <= 10
export const ready = (r: Region) => !!r.cell && r.cell.strength >= 5 && (r.unrest >= 60 || free(r))
export const risingNeeds = 5
export const canRise = (c: Campaign) => c.regions.filter(ready).length >= risingNeeds && !c.rising
export const latticeRate = (c: Campaign) => Math.max(0.5, 1.6 + factories(c) * 0.33 + (alive(c, 'vane') ? 0.8 : 0) - (c.known.includes('spoof') ? 1.5 : 0) - cells(c).filter((r) => r.cell!.stance === 'sabotage').reduce((n, r) => n + r.cell!.strength * 0.08, 0) - c.easy * 0.5)
export const fading = (c: Campaign) => 8 + [0, 5, 10, 16][level(c, 'stealth')] + (c.known.includes('skin') ? 6 : 0) - (alive(c, 'stroud') ? 3 : 0)
export const labRate = (c: Campaign) => [0, 2, 3, 5][level(c, 'lab')]
export const studiable = (c: Campaign) => techs.filter((t) => !c.known.includes(t.id) && (!t.needs || c.known.includes(t.needs)) && (!t.deep || c.opened.includes(t.branch)))
export const maxHull = (c: Campaign) => (c.known.includes('shell') ? 13 : 10)
export const running = (c: Campaign) => (c.known.includes('cold') ? { hull: 1, keep: 0.9, signature: 20 } : { hull: 3, keep: 0.7, signature: 35 })
function openUp(c: Campaign, id: Branch) {
  if (c.opened.includes(id)) return
  c.opened.push(id)
  note(c, `${branches[id].got}. There’s more to learn in the lab`, 'good')
}
function learnt(c: Campaign, id: string) {
  c.known.push(id)
  if (id === 'shell') c.hull += 3
}
export function modsOf(c: Campaign): Mods {
  const m = { ...noMods }
  for (const t of techs) if (c.known.includes(t.id)) for (const [k, v] of Object.entries(t.mods ?? {})) m[k as keyof Mods] += v
  const w = level(c, 'workshop')
  if (w > 0) m.health += 1
  if (w > 1) (m.charges += 1), (m.hack += 1)
  if (w > 2) m.power += 1
  return m
}
export function adaptedOf(c: Campaign) {
  const n = (v: number, by: number) => Math.min(3, Math.floor(v / by))
  return { blast: n(c.habits.blast, 3), quiet: n(c.habits.quiet, 5), range: n(c.habits.range, 26) }
}
const note = (c: Campaign, text: string, tone: Note['tone'] = 'plain', where?: string) => void c.notes.push({ tone, text, region: where })
const nameOf = (id: string) => places[id].name

// ---- Things you can do in a week. Each says why not, or nothing ----
export function hire(c: Campaign, name: string) {
  const m = c.pool.find((p) => p.name === name), cost = trades[person(name).trade].cost
  if (!m) return 'They’ve gone'
  if (c.supplies < cost) return 'Not enough supplies'
  if (c.crew.length >= 12) return 'No bunks left'
  c.supplies -= cost
  c.pool = c.pool.filter((p) => p !== m)
  if (level(c, 'training') > 2) (m.rank = 1), (m.xp = steps[0])
  c.crew.push(m)
}
export function upgrade(c: Campaign, id: RoomId) {
  const r = c.rooms[id]
  if (r.hurt) return 'Mend it first'
  if (r.level > 2) return 'As good as it gets'
  if (c.supplies < roomCost[r.level]) return 'Not enough supplies'
  if (id !== 'reactor' && powerUsed(c) + (r.on ? 1 : r.level + 1) > powerOf(c)) return 'Not enough power'
  c.supplies -= roomCost[r.level]
  r.level++
  r.on = true
}
export function toggle(c: Campaign, id: RoomId) {
  const r = c.rooms[id]
  if (id === 'reactor' || !r.level) return 'Nothing to switch'
  if (!r.on && powerUsed(c) + r.level > powerOf(c)) return 'Not enough power'
  r.on = !r.on
}
export const mendCost = 15
export function mendRoom(c: Campaign, id: RoomId) {
  const r = c.rooms[id]
  if (!r.hurt) return 'Nothing to mend'
  if (c.supplies < mendCost) return 'Not enough supplies'
  c.supplies -= mendCost
  r.hurt = false
}
export function study(c: Campaign, id: string) {
  if (!studiable(c).some((t) => t.id === id)) return 'Not yet'
  if (c.studying !== id) c.progress = Math.floor(c.progress / 2)
  c.studying = id
}
export const contactCost = 20
export function found(c: Campaign, id: string) {
  const r = region(c, id)
  if (r.cell) return 'You have people there'
  if (c.founded) return 'One a week'
  if (c.intel < contactCost) return 'Not enough intel'
  c.intel -= contactCost
  c.founded = true
  r.cell = { strength: 1, secrecy: 7, loyalty: 5, stance: 'low', leader: '', weeks: 0 }
}
export function order(c: Campaign, id: string, stance: Stance) {
  const cell = region(c, id).cell
  if (!cell) return 'Nobody there'
  if (stance === 'rise' && cell.strength < 3) return 'Too weak to rise'
  cell.stance = stance
}
// Somebody goes down for a week and teaches them.
export function train(c: Campaign, id: string, name: string) {
  const r = region(c, id), m = c.crew.find((v) => v.name === name)
  if (!r.cell || !m) return 'Nobody there'
  if (m.busy) return 'Busy already'
  if (c.crew.some((v) => v.busy === id)) return 'Somebody’s there already'
  m.busy = id
}
export const recall = (c: Campaign, name: string) => void c.crew.filter((m) => m.name === name).forEach((m) => (m.busy = ''))
// A veteran leaves the ship for good, and runs a cell.
export function lead(c: Campaign, id: string, name: string) {
  const r = region(c, id), m = c.crew.find((v) => v.name === name)
  if (!r.cell || !m) return 'Nobody there'
  if (r.cell.leader) return 'They have a leader'
  if (m.rank < 2) return 'Only a Hunter or better'
  c.crew = c.crew.filter((v) => v !== m)
  r.cell.leader = name
  r.cell.loyalty = 10
  r.cell.strength = Math.min(10, r.cell.strength + 2)
}
export const patchCost = 15
export function patchHull(c: Campaign) {
  if (c.hull >= maxHull(c)) return 'Nothing to mend'
  if (c.supplies < patchCost) return 'Not enough supplies'
  c.supplies -= patchCost
  c.hull++
}

// ---- Jobs ----
export const jobsAWeek = 2
export const scoutCost = 5
// Once you've seen the racks, you can't not look.
export const truth = (c: Campaign) => c.story.done.includes('works')
export function extraOf(c: Campaign, op: Op): Extra | undefined {
  if (op.kind === 'sabotage') return truth(c) || op.story === 'works' ? 'minds' : 'orderbook'
  return ({ heist: 'ledger', prison: 'records', convoy: 'sled', assassination: 'alive', hijack: 'air', defence: 'informer', boarding: 'officer' } as Partial<Record<Kind, Extra>>)[op.kind]
}
export const canScout = (op: Op) => !op.scouted && !['defence', 'boarding', 'strike', 'core'].includes(op.kind)
export function scout(c: Campaign, op: Op) {
  if (!canScout(op)) return 'Nothing more to find out'
  if (c.intel < scoutCost) return 'Not enough intel'
  c.intel -= scoutCost
  op.scouted = true
}
// Every way in there might be, and why you can't use it if you can't.
export function waysIn(c: Campaign, op: Op): { id: Way; name: string; does: string; no?: string }[] {
  const at = ways[sites[op.kind]], cell = region(c, op.region).cell
  if (!at) return []
  return [
    { id: 'front', name: 'The landing', does: 'Furthest from the job, and nearest the way home' },
    ...(at.side ? [{ id: 'side' as const, ...at.side, no: op.scouted || op.kind === 'core' ? undefined : 'Scout it first' }] : []),
    ...(at.cell ? [{ id: 'cell' as const, ...at.cell, does: at.cell.does + '. You can leave that way too', no: cell && cell.strength >= 3 ? undefined : 'Needs a cell there at 3 strength' }] : []),
  ]
}
export function missionOf(c: Campaign, op: Op): Mission {
  const way = waysIn(c, op).find((w) => w.id === op.way && !w.no)?.id
  return { clamps: op.clamps, posts: op.posts, way, twist: op.twist, extra: extraOf(c, op), kind: op.kind, site: sites[op.kind], threat: op.threat, seed: (c.seed ^ (op.id * 7919)) | 0, turned: op.turned, captives: op.captives, target: governors.find((g) => g.id === op.governor)?.name, adapted: adaptedOf(c) }
}
export function squadFor(c: Campaign, names: string[]): Fighter[] {
  return names.map((name) => {
    const m = c.crew.find((v) => v.name === name)!, friends = names.filter((n) => (m.bonds[n] ?? 0) >= 3).length
    return { name, rank: m.rank, trait: m.trait, hp: Math.max(1, healthOf(c, m) - m.hurt), aim: Math.min(10, friends * 5) - (m.shaken ? 10 : 0) - (level(c, 'medbay') > 2 ? 0 : m.scars * 2) }
  })
}
function learn(c: Campaign, m: Member, xp: number) {
  m.xp += xp
  while (m.rank < 4 && m.xp >= steps[m.rank]) {
    m.rank++
    note(c, `${m.name} is a ${ranks[m.rank]} now`, 'good')
  }
}
const lose = (r: Region, f: Facility) => {
  if (!r.has.includes(f)) return
  r.has = r.has.filter((x) => x !== f)
  r.lost.push([f, 7])
}
// Nobody's left behind on the dock. It costs you anyway.
export function settleStrike(c: Campaign, o?: Outcome) {
  const from = c.notes.length
  c.opening = false
  c.ops = c.ops.filter((v) => v.kind !== 'strike')
  c.hull = !o || o.done ? 9 : 7
  for (const f of o?.fighters ?? []) {
    const m = c.crew.find((v) => v.name === f.name)
    if (!m) continue
    m.kills += f.kills
    m.hurt = Math.min(f.max - 1, f.max - f.hp)
    if (f.fate !== 'home') {
      m.scars++
      note(c, `${m.name} was dragged up the ramp by the collar`, 'bad')
    }
    learn(c, m, 10 + f.kills * 4)
  }
  if (o) note(c, o.done ? 'She’s off the dock, with a hole in the hull' : 'The dockers got you to the ship. Not many of them got anywhere else', o.done ? 'good' : 'bad')
  c.story.queue.push({ id: 'landed', region: 'cairns' })
  return c.notes.slice(from)
}
export const strike = (c: Campaign): Op => ({ id: c.nextOp++, kind: 'strike', region: 'sovereign', threat: 1, weeks: 1, supplies: 0, intel: 0, turned: false })
// What you stayed behind for.
function keepExtra(c: Campaign, op: Op, r: Region, extra: Extra, n: number, won: boolean) {
  const near = places[op.region].near.map((v) => region(c, v))
  switch (extra) {
    case 'orderbook': c.intel += 10; note(c, 'The order book’s aboard. It’s a strange read', 'good'); break
    case 'records': c.intel += 12; note(c, 'The medical records are aboard', 'good'); break
    case 'ledger':
      c.tipped = c.week + 1
      for (const v of c.ops) v.scouted = true
      note(c, 'With the ledger, we know what’s waiting on every job this week and next', 'good')
      break
    case 'minds': {
      const before = c.minds
      c.minds += n
      openUp(c, 'synth')
      c.lattice = clamp(c.lattice - n * 1.5)
      note(c, `${n === 1 ? 'One mind came' : n + ' minds came'} out with us. The Lattice can’t see so well without them`, 'good')
      for (let i = Math.floor(before / 2); i < Math.floor(c.minds / 2); i++) {
        const name = stranger(c, 'Synth')
        if (name) note(c, `We found one of them a body. ${name} wants to fight`, 'good')
      }
      break
    }
    case 'sled': c.supplies += 45; note(c, 'We’ve got one of their sleds, and everything on it', 'good'); break
    case 'alive': {
      if (op.governor) c.captured.push(op.governor)
      const t = studiable(c).find((v) => v.id === c.studying) ?? studiable(c)[0]
      if (t) {
        learnt(c, t.id)
        if (c.studying === t.id) (c.studying = ''), (c.progress = 0)
      } else c.intel += 40
      note(c, `${governors.find((g) => g.id === op.governor)?.name ?? 'The governor'} is in the hold, and talking${t ? `. ${t.name} is ours` : ''}`, 'good')
      break
    }
    case 'air':
      if (!won) break
      for (const v of [r, ...near]) v.unrest = clamp(v.unrest + 8)
      note(c, 'We said the rest of it. People are writing it on walls', 'good', op.region)
      break
    case 'informer':
      if (!r.cell) break
      r.cell.secrecy = Math.min(10, r.cell.secrecy + 3)
      r.cell.loyalty = Math.min(10, r.cell.loyalty + 1)
      note(c, `The one who talked won’t talk again. The cell in ${nameOf(r.id)} knew them`, 'good', op.region)
      break
    case 'officer':
      c.intel += 15
      c.signature = clamp(c.signature - 10)
      note(c, 'Their officer is in the brig, and knows the patrol routes', 'good')
  }
}
// What a job changes, down there and up here.
export function settleJob(c: Campaign, op: Op, o: Outcome) {
  if (op.kind === 'strike') return settleStrike(c, o)
  const from = c.notes.length, r = region(c, op.region), won = o.done && o.fighters.some((f) => f.fate === 'home'), here = nameOf(op.region)
  c.jobs++
  if (op.kind !== 'boarding') c.tally.jobs++
  if (won && (op.kind === 'sabotage' || op.kind === 'prison')) c.tally[op.kind]++
  c.ops = c.ops.filter((v) => v.id !== op.id)
  const home = o.fighters.filter((f) => f.fate === 'home').map((f) => f.name)
  for (const f of o.fighters) {
    const m = c.crew.find((v) => v.name === f.name)
    if (!m) continue
    m.kills += f.kills
    m.jobs++
    if (f.fate !== 'home') {
      c.crew = c.crew.filter((v) => v !== m)
      if (f.fate === 'dead') c.dead.push({ name: m.name, week: c.week, how: `${here}, week ${c.week}` })
      else c.taken.push({ member: { ...m, hurt: 0, busy: '' }, region: op.region })
      note(c, f.fate === 'dead' ? `${m.name} was killed` : `${m.name} was taken alive. They’ll be in a black site somewhere`, 'bad', op.region)
      for (const v of c.crew) if ((v.bonds[m.name] ?? 0) >= 3) {
        v.shaken = 3
        note(c, `${v.name} isn’t taking it well`, 'bad')
      }
      continue
    }
    m.hurt = Math.max(0, f.max - f.hp)
    if (f.hp <= f.max * 0.25) {
      m.scars++
      note(c, `${m.name} came back with a scar`, 'bad')
    }
    for (const n of home) if (n !== m.name) m.bonds[n] = (m.bonds[n] ?? 0) + 1
    learn(c, m, (won ? 22 : 10) + op.threat * 3 + f.kills * 4)
  }
  c.signature = clamp(c.signature + (op.kind === 'boarding' ? 0 : 5 + o.loud * 2 + op.threat))
  c.habits.blast += o.tally.blasts
  c.habits.quiet += o.tally.knives
  c.habits.range += o.tally.shots
  for (const name of o.freed) {
    const back = c.taken.find((t) => t.member.name === name)
    if (!back && !c.crew.some((m) => m.name === name)) {
      c.pool = c.pool.filter((m) => m.name !== name)
      c.crew.push(newMember(c, name))
      note(c, `${name} isn’t going anywhere but with us`, 'good')
    }
    if (!back) continue
    c.taken = c.taken.filter((t) => t !== back)
    c.crew.push(back.member)
    note(c, `${name} is home`, 'good')
  }
  if (won) {
    c.supplies += op.supplies
    c.intel += op.intel
  }
  switch (op.kind) {
    case 'sabotage':
      if (!won) break
      lose(r, 'factory')
      c.lattice = clamp(c.lattice - 5)
      r.grip = clamp(r.grip - 12)
      r.unrest = clamp(r.unrest + 8)
      note(c, `The works in ${here} are gone. The Lattice drops back 5`, 'good', op.region)
      break
    case 'heist':
      if (!won) break
      c.supplies += Math.max(0, o.loot - 2) * 25
      r.unrest = clamp(r.unrest + 5)
      note(c, `The tax money from ${here} is ours${o.loot > 2 ? ', all of it' : ''}`, 'good', op.region)
      break
    case 'prison': {
      if (!won) break
      lose(r, 'prison')
      r.unrest = clamp(r.unrest + 12)
      r.grip = clamp(r.grip - 8)
      const join = Math.ceil(o.loose / 2)
      for (let i = 0; i < join; i++) stranger(c)
      if (r.cell) r.cell.strength = Math.min(10, r.cell.strength + 1)
      note(c, `The black site in ${here} is empty${join ? `. ${join} of them want to join` : ''}`, 'good', op.region)
      break
    }
    case 'assassination':
      if (!won) break
      r.governor = ''
      r.grip = clamp(r.grip - 22)
      r.unrest = clamp(r.unrest + 12)
      r.garrison = Math.max(1, r.garrison - 1)
      note(c, `${governors.find((g) => g.id === op.governor)?.name} is dead. ${here} has nobody in charge`, 'good', op.region)
      break
    case 'convoy':
      if (!won) break
      openUp(c, 'concord')
      c.lattice = clamp(c.lattice - 3)
      r.garrison = Math.max(1, r.garrison - 1)
      r.grip = clamp(r.grip - 8)
      note(c, `The garrison in ${here} goes short`, 'good', op.region)
      break
    case 'hijack':
      if (!won) break
      lose(r, 'tower')
      {
        const say = op.message === 'truth' && !truth(c) ? 'anger' : op.message ?? 'anger', near = places[op.region].near.map((n) => region(c, n))
        r.unrest = clamp(r.unrest + { anger: 20, call: 8, truth: 14 }[say])
        for (const n of near) n.unrest = clamp(n.unrest + { anger: 6, call: 0, truth: 10 }[say])
        if (c.known.includes('radio')) {
          const past = new Set(near.flatMap((n) => places[n.id].near))
          for (const n of c.regions) if (past.has(n.id) && n !== r && !near.includes(n)) n.unrest = clamp(n.unrest + { anger: 6, call: 0, truth: 10 }[say])
        }
        if (say === 'truth') c.lattice = clamp(c.lattice - 2)
        if (say === 'call') {
          for (const v of [r, ...near]) if (v.cell) v.cell.strength = Math.min(10, v.cell.strength + 1)
          stranger(c)
        }
      }
      note(c, `Everybody in ${here} heard it, and so did next door`, 'good', op.region)
      break
    case 'defence':
      if (won && r.cell) {
        Object.assign(r.cell, { loyalty: Math.min(10, r.cell.loyalty + 2), secrecy: Math.min(10, r.cell.secrecy + 3) })
        note(c, `The cell in ${here} got away. They won’t forget it`, 'good', op.region)
      } else crush(c, r)
      break
    case 'boarding':
      c.boarded = undefined
      c.signature = won ? 25 : 45
      c.hull = Math.max(0, c.hull - (won ? 1 : 5))
      note(c, won ? 'The ship is ours again' : 'We got them off in the end. The ship’s in a bad way', won ? 'good' : 'bad')
      if (c.hull > 0) graveyard(c)
      break
    case 'core':
      if (won) c.ending = 'free'
      else {
        c.lattice = clamp(c.lattice + 10)
        for (const v of cells(c)) if (rand(c) < 0.4) crush(c, v)
        note(c, 'The core is still standing, and so are they', 'bad')
      }
      c.rising = 0
      break
  }
  const extra = extraOf(c, op)
  if (extra && o.extra) keepExtra(c, op, r, extra, o.extra, won)
  if (op.twist === 'civilians' && (o.loud || o.tally.blasts)) {
    const cost = o.tally.blasts ? 12 : 4
    r.unrest = clamp(r.unrest - cost)
    note(c, o.tally.blasts ? `There were people in the way in ${here}. We’ve stopped counting. Unrest −${cost}` : `People got hurt in ${here}, running from it. Unrest −${cost}`, 'bad', op.region)
  }
  if (o.talked) {
    c.intel += 8
    note(c, `${o.talked}’s old friend went home, and left us a map. +8 intel`, 'good')
  }
  const sorry = c.crew.find((m) => m.name === o.shot)
  if (sorry) {
    sorry.shaken = Math.max(sorry.shaken, 2)
    note(c, `${sorry.name} knew one of the guards. They were at school together`, 'bad')
  }
  if (op.story) {
    if (won) c.story.done.push(op.story), c.story.queue.push({ id: op.story + '-done', region: op.region })
    else c.story.again = c.week + 2
  }
  if (c.tally.jobs === 2 && op.kind !== 'boarding') c.story.queue.push({ id: 'memo', region: op.region })
  if (!won && op.kind !== 'defence' && op.kind !== 'boarding' && op.kind !== 'core') {
    r.grip = clamp(r.grip + 4)
    note(c, `${here} got away from us`, 'bad', op.region)
  }
  nextBeat(c)
  check(c)
  return c.notes.slice(from)
}
function crush(c: Campaign, r: Region) {
  if (!r.cell) return
  const { leader } = r.cell
  if (leader) c.dead.push({ name: leader, week: c.week, how: `Leading the cell in ${nameOf(r.id)}` })
  r.cell = undefined
  r.unrest = clamp(r.unrest - 10)
  r.grip = clamp(r.grip + 8)
  note(c, `The cell in ${nameOf(r.id)} is gone${leader ? `, and ${leader} with it` : ''}`, 'bad', r.id)
}
// The next bit of story, when there's one due. It waits a while if you turn it down or make a mess of it.
export function nextBeat(c: Campaign) {
  const b = beats.find((v) => !c.story.done.includes(v.id))
  if (!b || c.ops.some((o) => o.story) || c.week < c.story.again || c.rising || !b.when(c)) return
  const could = c.regions.filter((r) => !free(r) && (!b.needs || r.has.includes(b.needs)) && !c.ops.some((o) => o.region === r.id && (o.kind === 'defence' || o.kind === 'core')))
  const r = could.sort((x, y) => threatOf(c, x) - threatOf(c, y) || Number(!!y.cell) - Number(!!x.cell))[0]
  if (!r) return
  c.ops = c.ops.filter((o) => o.region !== r.id)
  const inside = c.taken.slice(0, 2).map((t) => t.member.name), known = [...c.crew, ...c.dead].some((m) => m.name === 'Baek') || inside.includes('Baek')
  c.ops.unshift({ id: c.nextOp++, kind: b.kind, region: r.id, threat: Math.min(b.most, threatOf(c, r)), weeks: 4, turned: rand(c) < 0.5, captives: b.id === 'ward' ? [...(known ? [] : ['Baek']), ...inside] : undefined, supplies: 40, intel: 15, story: b.id })
  if (!c.story.offered.includes(b.id)) c.story.offered.push(b.id), c.story.queue.push({ id: b.id + '-offer', region: r.id })
  c.story.again = 0
}
function stranger(c: { seed: number; crew: Member[]; pool: Member[]; dead: { name: string }[]; taken: { member: Member }[]; regions: Region[] }, from?: string) {
  const used = new Set([...c.crew, ...c.pool, ...c.dead, ...c.taken.map((t) => t.member)].map((m) => m.name).concat(c.regions.flatMap((r) => (r.cell?.leader ? [r.cell.leader] : []))))
  const left = people.filter((p) => !used.has(p.name) && (!from || p.from === from))
  if (!left.length) return
  const m = newMember(c, pick(c, left).name)
  c.pool.push(m)
  return m.name
}
function restock(c: Parameters<typeof stranger>[0]) {
  c.pool = c.pool.slice(-2)
  while (c.pool.length < 3) {
    const n = c.pool.length
    stranger(c)
    if (c.pool.length === n) break
  }
}

export const threatOf = (c: { week: number; easy: number }, r: Region) => clamp(Math.round(r.garrison * 0.75 + c.week / 9 - (r.cell && r.cell.strength > 5 ? 1 : 0) - c.easy), 1, 5)
// Most jobs have something odd about them. Harrow reads the post, so while Harrow's about they often know you're coming.
function oddity(c: Campaign, kind: Kind, threat: number): Twist | undefined {
  if (c.week < 2 || rand(c) > 0.7) return
  const list: Twist[] = ['night', 'inspection', 'civilians', 'storm', 'friend']
  if (threat > 1) list.push('dogs')
  if (alive(c, 'harrow')) list.push('knew', 'knew')
  return pick(c, kind === 'convoy' ? list.filter((v) => v !== 'civilians') : list)
}
function freshOps(c: Campaign) {
  const want = 2 + level(c, 'comms')
  for (let n = 0; n < 40 && c.ops.filter((o) => o.kind !== 'defence').length < want; n++) {
    const r = pick(c, c.regions.filter((v) => !free(v))), kinds: Kind[] = ['heist', 'convoy']
    if (r.has.includes('factory')) kinds.push('sabotage', 'sabotage')
    if (r.has.includes('prison')) kinds.push('prison')
    if (r.has.includes('tower')) kinds.push('hijack')
    if (r.governor && c.week > 5 && r.cell) kinds.push('assassination', 'assassination')
    const kind = pick(c, kinds)
    if (c.ops.some((o) => o.region === r.id || (o.kind === kind && c.ops.length < 5))) continue
    // There's always something somebody new can do.
    const threat = threatOf(c, r)
    if (threat > (c.week < 3 ? 1 : c.week < 6 ? 2 : 5) + (n > 25 ? 1 : 0)) continue
    const held = kind === 'prison' ? c.taken.slice(0, 2).map((t) => t.member.name) : []
    c.ops.push({ twist: oddity(c, kind, threat), id: c.nextOp++, kind, region: r.id, threat, weeks: kind === 'assassination' ? 3 : 2, turned: rand(c) < 0.5, governor: kind === 'assassination' ? r.governor : undefined, captives: held,
      supplies: { heist: 55, convoy: 40, sabotage: 20, prison: 15, hijack: 10, assassination: 25, defence: 0, boarding: 0, core: 0, strike: 0 }[kind] + threat * 5, intel: { heist: 5, convoy: 5, sabotage: 8, prison: 12, hijack: 8, assassination: 20, defence: 0, boarding: 0, core: 0, strike: 0 }[kind] })
  }
  // If they're holding somebody of yours, you hear about it.
  const inside = c.taken.slice(0, 2).map((t) => t.member.name), known = c.ops.find((o) => o.kind === 'prison')
  if (known) known.captives = [...(known.captives?.includes('Baek') && !inside.includes('Baek') && known.story ? ['Baek'] : []), ...inside]
  else if (inside.length) {
    const r = c.regions.find((v) => v.has.includes('prison') && !c.ops.some((o) => o.region === v.id))
    if (r) c.ops.push({ id: c.nextOp++, kind: 'prison', region: r.id, threat: threatOf(c, r), weeks: 3, turned: rand(c) < 0.5, captives: inside, supplies: 15, intel: 10 })
  }
  if (c.week <= c.tipped) for (const o of c.ops) o.scouted = true
}

// ---- Trouble at home ----
export type Dilemma = { title: string; text: (where: string, who: string) => string; from: string; choices: [string, string][] }
export const dilemmas: Record<string, Dilemma> = {
  bank: { title: 'The hospital', from: 'cell', text: (w) => `The cell in ${w} wants to rob a hospital’s safe. The money’s real. So are the patients.`, choices: [['Let them', '+45 supplies, −10 unrest'], ['Not like that', '−2 loyalty']] },
  informer: { title: 'An informer', from: 'cell', text: (w) => `Somebody in ${w} has been talking. The cell thinks it knows who. It isn’t sure.`, choices: [['Deal with it', '+3 secrecy, −1 loyalty, −1 strength'], ['Get proof first', '−2 secrecy, −8 intel']] },
  boy: { title: 'Too young', from: 'cell', text: (w) => `Forty kids from a school in ${w} want to fight. The oldest is fifteen.`, choices: [['Send them home', '+2 loyalty'], ['They can carry messages', '+2 strength, −6 unrest']] },
  offer: { title: 'A way out', from: 'governor', text: () => 'A Concord clerk will sell you a list of every patrol for a month. They want a lot for it.', choices: [['Pay', '−40 supplies, +25 intel'], ['Report it’s a trap', 'Nothing happens']] },
  wedding: { title: 'A wedding', from: 'ship', text: (_, who) => `${who} wants a week off. It’s their sister’s wedding, and it’s in occupied territory.`, choices: [['Go', 'They’re away a week. No longer shaken, and worth 25 experience'], ['Not now', 'They’re shaken for two weeks']] },
  fuel: { title: 'Leaking coolant', from: 'ship', text: () => 'The coolant line’s gone again. We can vent it, and everybody will see. Or we can patch it with what we’ve got.', choices: [['Vent it', '+15 signature'], ['Patch it', '−25 supplies']] },
  rival: { title: 'The other lot', from: 'cell', text: (w) => `A rival group in ${w} is burning farms and calling it freedom. They have guns and nobody likes them.`, choices: [['Take them in', '+2 strength, −8 unrest'], ['Run them off', '+8 unrest, −1 strength']] },
  song: { title: 'The song', from: 'cell', text: (w) => `There’s a song about you in ${w}. It’s rude, it’s catchy, and it has the ship’s name in it.`, choices: [['Let them sing', '+10 unrest, +8 signature'], ['Ask them to stop', '−1 loyalty']] },
  // These only come back because of something you did.
  caught: { title: 'The messengers', from: 'later', text: (w) => `Two of the kids who carry messages in ${w} have been picked up. The Concord will let them go for the names of six people in the cell. They’ve sent a school photograph, so you know they mean it.`, choices: [['Give them the names', '−3 strength, −3 secrecy. The kids go home'], ['We don’t trade', '−4 loyalty, +12 unrest. The kids don’t go home']] },
  wrong: { title: 'The wrong one', from: 'later', text: (w) => `Somebody in ${w} is still talking to the Concord. So it wasn’t the one you dealt with.`, choices: [['Tell the family', '−2 loyalty, +2 secrecy'], ['Say nothing', '−3 secrecy, and somebody aboard is shaken']] },
}
function trouble(c: Campaign) {
  const due = c.later.find((l) => l.week <= c.week)
  if (due) {
    c.later = c.later.filter((l) => l !== due)
    if (region(c, due.region).cell) return void (c.dilemma = { id: due.id, region: due.region, who: pick(c, c.crew)?.name ?? '' })
  }
  if (c.week < 3 || rand(c) > 0.45) return
  const at = cells(c), who = c.crew.filter((m) => !m.busy)
  const could = Object.entries(dilemmas).filter(([id, d]) => d.from !== 'later' && !c.met.slice(-5).includes(id) && (d.from === 'cell' ? at.length : d.from === 'ship' ? who.length > 4 : true))
  if (!could.length) return
  const [id] = pick(c, could)
  c.met.push(id)
  c.dilemma = { id, region: at.length ? pick(c, at).id : 'cairns', who: pick(c, who)?.name ?? '' }
}
export function choose(c: Campaign, way: 0 | 1) {
  const d = c.dilemma
  if (!d) return
  const r = region(c, d.region), cell = r.cell ?? ({ strength: 0, secrecy: 0, loyalty: 0 } as Cell), m = c.crew.find((v) => v.name === d.who), first = way === 0
  const add = (k: 'strength' | 'secrecy' | 'loyalty', n: number) => (cell[k] = clamp(cell[k] + n, k === 'strength' ? 1 : 0, 10))
  const stir = (n: number) => (r.unrest = clamp(r.unrest + n))
  if (d.id === 'bank') first ? ((c.supplies += 45), stir(-10)) : add('loyalty', -2)
  if (d.id === 'informer') first ? (add('secrecy', 3), add('loyalty', -1), add('strength', -1)) : (add('secrecy', -2), (c.intel = Math.max(0, c.intel - 8)))
  if (d.id === 'boy') first ? add('loyalty', 2) : (add('strength', 2), stir(-6))
  if (d.id === 'offer' && first) (c.supplies = Math.max(0, c.supplies - 40)), (c.intel += 25)
  if (d.id === 'wedding' && m) first ? ((m.busy = 'leave'), (m.shaken = 0), learn(c, m, 25)) : (m.shaken = Math.max(m.shaken, 2))
  if (d.id === 'fuel') first ? (c.signature = clamp(c.signature + 15)) : (c.supplies = Math.max(0, c.supplies - 25))
  if (d.id === 'rival') first ? (add('strength', 2), stir(-8)) : (add('strength', -1), stir(8))
  if (d.id === 'song') first ? (stir(10), (c.signature = clamp(c.signature + 8))) : add('loyalty', -1)
  // Some things come back.
  if (d.id === 'boy' && !first) c.later.push({ id: 'caught', week: c.week + 5, region: d.region })
  if (d.id === 'informer' && first) c.later.push({ id: 'wrong', week: c.week + 4, region: d.region })
  if (d.id === 'caught') first ? (add('strength', -3), add('secrecy', -3)) : (add('loyalty', -4), stir(12))
  if (d.id === 'wrong') first ? (add('loyalty', -2), add('secrecy', 2)) : (add('secrecy', -3), m && (m.shaken = Math.max(m.shaken, 3)))
  c.dilemma = undefined
}

// ---- The week goes by ----
export function endWeek(c: Campaign) {
  if (c.ending) return
  c.notes = []
  c.history.push({ week: c.week, grip: Math.round(c.regions.reduce((n, r) => n + r.grip, 0) / c.regions.length), lattice: Math.round(c.lattice) })
  // Jobs you turned down.
  for (const o of c.ops) {
    o.weeks--
    if (o.weeks <= 0 && o.kind === 'defence') crush(c, region(c, o.region))
  }
  c.ops = c.ops.filter((o) => o.weeks > 0 && o.kind !== 'core')
  c.rising = 0
  let income = 12
  for (const r of cells(c)) income += cellWeek(c, r)
  // The ship.
  const cost = c.crew.length * upkeep
  c.supplies += income - cost
  if (c.supplies < 0) {
    c.supplies = 0
    for (const m of c.crew) m.shaken = Math.max(m.shaken, 1)
    note(c, 'There isn’t enough food. Nobody’s at their best', 'bad')
  }
  c.intel += 3 + [0, 0, 3, 6][level(c, 'comms')] + (c.known.includes('cipher') ? 4 : 0)
  const heal = [2, 5, 8, 11][level(c, 'medbay')], drill = [0, 6, 10, 15][level(c, 'training')]
  for (const m of c.crew) {
    m.hurt = Math.max(0, m.hurt - heal)
    m.shaken = Math.max(0, m.shaken - 1)
    if (!m.busy && drill) learn(c, m, drill)
    m.busy = ''
  }
  // When the ship's empty, the cells send who they can.
  const sent = [...cells(c)].sort((a, b) => b.cell!.strength - a.cell!.strength)
  for (const r of sent) {
    if (c.crew.length >= 4 || r.cell!.strength < 2) break
    const n = c.pool.length
    stranger(c)
    if (c.pool.length === n) break
    const m = c.pool.pop()!
    c.crew.push(m)
    r.cell!.strength--
    note(c, `${nameOf(r.id)} has sent us ${m.name}`, 'good', r.id)
  }
  if (c.studying) {
    c.progress += labRate(c)
    const t = techs.find((v) => v.id === c.studying)!
    if (c.progress >= t.cost) {
      learnt(c, t.id)
      c.progress -= t.cost
      c.studying = ''
      note(c, `${t.name}: ${t.does.charAt(0).toLowerCase() + t.does.slice(1)}`, 'good')
    }
  }
  empire(c)
  c.signature = clamp(c.signature - fading(c))
  for (const r of Object.values(c.rooms)) r.dark = false
  for (const k of ['blast', 'quiet', 'range'] as const) c.habits[k] *= 0.88
  c.founded = false
  c.jobs = 0
  c.week++
  restock(c)
  freshOps(c)
  nextBeat(c)
  trouble(c)
  sweep(c)
  check(c)
}
function cellWeek(c: Campaign, r: Region) {
  const cell = r.cell!, here = nameOf(r.id), sent = c.crew.find((m) => m.busy === r.id), led = cell.leader ? 1 : 0
  cell.weeks++
  if (sent) {
    cell.strength = Math.min(10, cell.strength + (level(c, 'training') > 1 ? 2 : 1))
    cell.loyalty = Math.min(10, cell.loyalty + 1)
    learn(c, sent, 12)
    note(c, `${sent.name} trained the cell in ${here}`, 'good', r.id)
  }
  if (c.known.includes('presses')) r.unrest = clamp(r.unrest + 1)
  const slip = c.known.includes('drops') ? 0.5 : 1
  let hunted = r.garrison * 0.02 + (r.governor === 'harrow' ? 0.12 : 0) - cell.secrecy * 0.018 - led * 0.05
  let income = 0
  // A cell that doesn't trust you does as it likes.
  const stance: Stance = cell.loyalty < 3 && cell.strength > 2 ? 'rise' : cell.stance
  if (stance !== cell.stance) note(c, `The cell in ${here} isn’t listening to us`, 'bad', r.id)
  if (stance === 'low') {
    income = 3 + cell.strength
    cell.secrecy = Math.min(10, cell.secrecy + 1)
    hunted -= 0.08
  } else if (stance === 'recruit') {
    income = 2
    cell.strength = Math.min(10, cell.strength + (r.unrest > 45 ? 1 : 0.5) + led * 0.5)
    r.unrest = clamp(r.unrest + 3)
    cell.secrecy = Math.max(0, cell.secrecy - 0.5 * slip)
    hunted += 0.05
  } else if (stance === 'sabotage') {
    r.grip = clamp(r.grip - 1 - cell.strength * 0.5)
    r.unrest = clamp(r.unrest + 2)
    cell.secrecy = Math.max(0, cell.secrecy - slip)
    hunted += 0.12
    if (rand(c) < cell.strength * 0.03 && r.garrison > 1) {
      r.garrison--
      note(c, `The cell in ${here} has worn the garrison down`, 'good', r.id)
    }
  } else {
    r.grip = clamp(r.grip - 3 - cell.strength * 1.3)
    r.unrest = clamp(r.unrest + 5)
    cell.strength = Math.max(1, cell.strength - r.garrison * 0.35)
    cell.secrecy = Math.max(0, cell.secrecy - 2 * slip)
    hunted += 0.16
    if (free(r)) note(c, `${here} is free`, 'good', r.id)
  }
  if (free(r)) {
    income += 6
    hunted -= 0.15
  }
  if (rand(c) < hunted && !c.ops.some((o) => o.region === r.id && o.kind === 'defence')) {
    c.ops = c.ops.filter((o) => o.region !== r.id)
    c.ops.push({ id: c.nextOp++, kind: 'defence', region: r.id, threat: threatOf(c, r), weeks: 1, supplies: 10, intel: 5, turned: false })
    note(c, `They’ve found the cell in ${here}. It won’t last the week without us`, 'bad', r.id)
  }
  return Math.round(income)
}
function empire(c: Campaign) {
  c.lattice = clamp(c.lattice + latticeRate(c))
  for (const r of c.regions) {
    const near = places[r.id].near.map((n) => region(c, n))
    if (r.has.includes('barracks')) r.grip = clamp(r.grip + 2)
    else if (!r.cell && !free(r)) r.grip = clamp(r.grip + 0.5)
    if (r.has.includes('tower')) r.unrest = clamp(r.unrest - 1.5)
    // Unrest runs down the roads.
    if (near.some(free)) r.unrest = clamp(r.unrest + 2)
    for (const l of r.lost) l[1]--
    for (const [f, left] of r.lost) if (left <= 0 && !free(r) && r.grip > 40) {
      r.has.push(f)
      note(c, `They’ve rebuilt the ${{ factory: 'Lattice works', prison: 'black site', tower: 'tower', barracks: 'barracks' }[f]} in ${nameOf(r.id)}`, 'bad', r.id)
    }
    r.lost = r.lost.filter(([, left]) => left > 0 || free(r) || r.grip <= 40)
    if (r.governor === 'thorne' && c.week % 4 === 0) for (const n of near) n.garrison = Math.min(5, n.garrison + 1)
  }
  // Every other week they send people to wherever's worst.
  if (c.week % 2 === 0) {
    const worst = [...c.regions].filter((r) => !free(r)).sort((a, b) => b.unrest - b.grip * 0.4 - (a.unrest - a.grip * 0.4))[0]
    if (worst && worst.garrison < 5) {
      worst.garrison++
      note(c, `Reinforcements are landing in ${nameOf(worst.id)}`, 'bad', worst.id)
    }
  }
  if (c.lattice >= 70 && c.lattice - latticeRate(c) < 70) note(c, 'The Lattice covers most of the planet. It’s starting to see us', 'bad')
}
function check(c: Campaign) {
  if (c.ending) return
  if (cells(c).filter((r) => r.cell!.loyalty >= 6).length >= 3) openUp(c, 'people')
  if (c.signature >= 100 && !c.patrol && !c.boarded) spotted(c, 'cutter')
  if (c.hull <= 0) c.ending = 'ship'
  else if (c.lattice >= 100) c.ending = 'lattice'
  else if (c.crew.length < 1 && !cells(c).some((r) => r.cell!.strength >= 2) && !c.pool.some((p) => trades[person(p.name).trade].cost <= c.supplies)) c.ending = 'spent'
}
// With nowhere else to hide, you go in among the big wrecks.
function graveyard(c: Campaign) {
  if (c.opened.includes('krell')) return
  openUp(c, 'krell')
  c.story.queue.push({ id: 'graveyard', region: 'cairns' })
}
// ---- Getting found ----
export const patrolChance = (c: Campaign) => (c.signature < 40 ? 0 : c.signature < 70 ? 0.15 : 0.35) * (alive(c, 'stroud') ? 1 : 0.5)
function spotted(c: Campaign, kind: Hunter, warned = false) {
  c.patrol = { kind, warned }
  c.due = undefined
  c.lastSeen = c.week
  if (kind === 'cruiser') c.stroud++
}
// Every week the ship's bright enough to see, somebody might come and look. Not two weeks running.
function sweep(c: Campaign) {
  if (c.patrol || c.boarded || c.rising) return
  // Stroud comes out in person twice: once when you've made a name for yourself, and once when the Lattice is nearly there.
  const comes = alive(c, 'stroud') && c.signature >= 40 && ((c.stroud === 0 && c.tally.jobs >= 14 && c.week > 12) || (c.stroud === 1 && c.lattice >= 65))
  if (c.due) {
    if (c.signature >= 40) return spotted(c, c.due, true)
    note(c, 'They came looking, and we were too quiet to find', 'good')
    c.due = undefined
    return
  }
  if (c.week < 3 || c.week - c.lastSeen < 3 || (!comes && rand(c) >= patrolChance(c))) return
  const kind: Hunter = comes ? 'cruiser' : c.signature < 70 ? 'picket' : 'hunter'
  if (!c.known.includes('listen')) return spotted(c, kind)
  c.due = kind
  note(c, `We’ve heard them talking. ${{ picket: 'A picket', hunter: 'A hunter', cutter: 'A cutter', cruiser: 'Stroud’s cruiser' }[kind]} will be here next week, unless we’re under 40 signature by then`, 'bad')
}
// Everything off, and hope. They know where you are at 100, so there's no hiding from a cutter.
export const hideOdds = (c: Campaign) => (c.patrol?.kind === 'cutter' ? 0 : clamp(45 + c.rooms.stealth.level * 12 + (c.known.includes('skin') ? 12 : 0) - { picket: 0, hunter: 15, cutter: 0, cruiser: 20 }[c.patrol?.kind ?? 'picket'], 10, 90))
export function hide(c: Campaign) {
  const won = rand(c) * 100 < hideOdds(c)
  for (const [id, r] of Object.entries(c.rooms)) if (id !== 'stealth' && id !== 'reactor') r.dark = true
  if (won) {
    c.patrol = undefined
    c.signature = clamp(c.signature - 10)
    note(c, 'They went by close enough to read the paint. The rooms we shut stay shut this week', 'good')
  }
  return won
}
// A picket's only dangerous if it gets home.
export function letGo(c: Campaign) {
  c.patrol = undefined
  c.signature = clamp(c.signature + 25)
  note(c, 'The picket went home and told everybody. Signature +25', 'bad')
  check(c)
}
export function handsOf(c: Campaign): Hand[] {
  return c.crew.filter((m) => fit(c, m)).map((m) => ({ name: m.name, rank: m.rank, good: stationList.filter((s) => stations[s].trades.includes(person(m.name).trade)) }))
}
export function fightOf(c: Campaign, seen = false): Fight {
  const { kind, warned } = c.patrol!, dark = Object.values(c.rooms).some((r) => r.dark)
  return engage({ kind, seed: (c.seed ^ (c.week * 7919)) | 0, threat: clamp(Math.floor(c.week / 10) - c.easy, 0, 2), reactor: power[c.rooms.reactor.level], rooms: c.rooms, dark, hull: c.hull, gap: kind === 'picket' || !seen ? (warned && kind !== 'picket' ? 3 : 2) : 1, hands: handsOf(c), pointGuns: c.known.includes('point'), echo: c.known.includes('echo') })
}
// A ship fight on its own, with no war round it: the ship and crew as they'd be about when this one turns up.
export function practice(kind: Hunter, seed = Date.now() | 0): Fight {
  const c = begin(seed), on = (id: RoomId, n: 1 | 2) => (c.rooms[id] = { level: n, on: true })
  c.week = { picket: 4, hunter: 7, cutter: 11, cruiser: 15 }[kind]
  on('reactor', 2)
  on('stealth', 1)
  on('workshop', 1)
  if (kind !== 'picket') c.known.push('echo')
  for (const m of c.crew.slice(0, 3)) m.rank = 2
  c.patrol = { kind }
  return fightOf(c)
}
// What's left of everybody afterwards.
export function settleFight(c: Campaign, f: Fight) {
  const from = c.notes.length, posts = stationList.map((s: Station) => f.crew[s])
  c.hull = f.hull
  c.patrol = undefined
  const broken: string[] = []
  for (const [id, b] of Object.entries(f.rooms) as [RoomId, Fight['rooms'][RoomId]][]) {
    const r = c.rooms[id]
    if (b.hurt && !r.hurt && r.level) broken.push(rooms[id].name.toLowerCase())
    r.hurt = b.hurt && r.level > 0
    if (b.shut) r.dark = true
  }
  if (broken.length) note(c, `Out until somebody mends ${broken.length > 1 ? 'them' : 'it'}: ${broken.join(', ')}`, 'bad')
  // With the reactor hurt there might not be enough to go round.
  for (const id of ['lab', 'training', 'comms', 'workshop', 'medbay', 'hangar', 'stealth'] as RoomId[]) if (powerUsed(c) > powerOf(c) && c.rooms[id].level) c.rooms[id].on = false
  for (const m of c.crew) {
    if (!posts.includes(m.name)) continue
    // Nobody dies at their station, but they can be carried off it.
    if (f.pain[m.name]) m.hurt = Math.min(healthOf(c, m) - 1, m.hurt + f.pain[m.name]), note(c, `${m.name} was hurt`, 'bad')
    learn(c, m, 14)
  }
  if (f.over === 'crippled') {
    const worth = { picket: 30, hunter: 55, cutter: 70, cruiser: 150 }[f.kind]
    c.supplies += worth
    c.intel += 10
    c.signature = Math.min(c.signature, 25)
    note(c, `We went through what was left of them. +${worth} supplies, +10 intel`, 'good')
  } else if (f.over === 'away') {
    c.signature = Math.min(c.signature, 35)
    note(c, f.kind === 'cruiser' ? 'We got past Stroud. Not many people can say that' : 'They’ve lost us', 'good')
  } else if (f.over === 'reported') {
    c.signature = clamp(c.signature + 25)
    note(c, 'It got the message out. Signature +25', 'bad')
  } else if (f.over === 'boarded') {
    c.boarded = { clamps: f.held, posts }
    note(c, 'They’re aboard', 'bad')
  }
  if (c.hull > 0 && f.over !== 'boarded') graveyard(c)
  check(c)
  return c.notes.slice(from)
}
// Run, whatever it costs.
export function flee(c: Campaign) {
  const cost = running(c)
  c.patrol = undefined
  c.signature = cost.signature
  c.hull = Math.max(0, c.hull - cost.hull)
  c.supplies = Math.floor(c.supplies * cost.keep)
  note(c, 'We ran. It cost us', 'bad')
  if (c.hull > 0) graveyard(c)
  check(c)
}
export const boarders = (c: Campaign): Op => ({ id: c.nextOp++, kind: 'boarding', region: 'cairns', threat: clamp(1 + Math.round(c.week / 7) - c.easy, 1, 5), weeks: 1, supplies: 0, intel: 0, turned: false, clamps: c.boarded?.clamps, posts: c.boarded?.posts })
// Nobody left standing to fight them off.
export function overrun(c: Campaign) {
  c.boarded = undefined
  c.signature = 45
  c.hull = Math.max(0, c.hull - 5)
  c.supplies = Math.floor(c.supplies / 2)
  note(c, 'There was nobody fit to stop them. They took what they wanted, and wrecked what they didn’t', 'bad')
  check(c)
}
// The word goes out.
export function rise(c: Campaign) {
  if (!canRise(c)) return 'Not enough of them are ready'
  const fronts = c.regions.filter(ready)
  c.rising = fronts.length
  for (const r of fronts) {
    r.cell!.stance = 'rise'
    r.grip = clamp(r.grip - 25)
    r.unrest = clamp(r.unrest + 15)
  }
  c.ops.push({ id: c.nextOp++, kind: 'core', region: 'meridian', threat: clamp(6 - Math.floor((fronts.length - risingNeeds) / 2) - 1, 2, 5), weeks: 1, supplies: 0, intel: 0, turned: false })
}
export const save = (c: Campaign) => JSON.stringify(c)
// Wars saved before the planet was Ostra used other ids for its regions.
const renamed: Record<string, string> = { pacifica: 'longshelf', atlantica: 'sovereign', gulf: 'shallows', andes: 'cairns', amazon: 'greenwater', west: 'assembly', north: 'rime', marches: 'tollmarch', volga: 'ironreach', siberia: 'whitequarter', steppe: 'windlands', levant: 'saltgate', sahara: 'glassdesert', guinea: 'amber', cape: 'southhollow', deccan: 'terraces', yellow: 'meridian', austral: 'scatter' }
export function load(text: string | null): Campaign | undefined {
  try {
    const found = /^\{"version":[12],/.test(text ?? '') ? text!.replace(/"([a-z]+)"/g, (all, id) => (Object.hasOwn(renamed, id) ? `"${renamed[id]}"` : all)) : text ?? ''
    const c = JSON.parse(found) as Campaign
    // A war from before there was a story joins it after the dock.
    if ((c.version as number) === 1) Object.assign(c, { opening: false, story: { queue: [], done: [], offered: [], again: 0 }, tally: { jobs: 0, sabotage: 0, prison: 0 }, minds: 0, captured: [], tipped: 0, later: [] })
    if ((c.version as number) < 3) c.version = 3
    // Before there were ship fights, being found meant being boarded.
    const old = c as unknown as { raid?: boolean }
    if (old.raid) c.patrol = { kind: 'cutter' }
    delete old.raid
    c.lastSeen ??= 0
    c.stroud ??= 0
    c.opened ??= ['dock', ...(c.minds ? ['synth' as const] : []), ...(c.known.includes('servos') || c.known.includes('piercing') ? ['concord' as const] : [])]
    return c.version === 3 && Array.isArray(c.regions) && c.regions.length === Object.keys(places).length ? c : undefined
  } catch {
    return undefined
  }
}
