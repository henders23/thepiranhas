import { engage, foresee, give, hunters, mostPower, resolve, shut, spare, stationList, theirShots, worth, type Fight, type Start, type Station } from '../src/rules/fight.ts'

// Flies a ship about as well as somebody who reads the screen.
export function fly(f: Fight, frugal = false) {
  while (!f.over && f.round < 40) {
    if (!frugal || f.hull < 6 || f.held) for (const id of ['lab', 'training', 'hangar', 'workshop', 'medbay', 'comms'] as const) if (f.rooms[id].on && !f.rooms[id].hurt) shut(f, id)
    let best = -1e9, pick: Fight | undefined
    const marks = (Object.keys(f.parts) as (keyof typeof hunters.picket.parts)[]).filter((p) => f.parts[p])
    for (const helm of ['run', 'weave', 'pass'] as const) for (const core of ['hide', 'jam'] as const) for (const mark of marks) for (const lead of splits) {
      const g = structuredClone(f)
      Object.assign(g, { helm, core, mark, echoing: g.echo && g.plan[0].do === 'fire' })
      for (const s of stationList) g.power[s] = 0
      for (const s of lead) if (spare(g) > 0) give(g, s, 1)
      for (const s of lead) while (spare(g) > 0 && !give(g, s, 1));
      const { then } = foresee(g), p = then.parts
      const chase = f.kind === 'picket'
      const v = (then.over ? { away: 40, crippled: 60, boarded: -40, reported: -40  }[then.over] : 0) + then.hull * 6 - Object.values(then.rooms).filter((r) => r.hurt).length * 3 - then.held * 5 - then.calls * 8 - (p.hull ?? 0) * (chase ? 5 : 1.6) - (p.engines ?? 0) * (chase ? 1 : 3) - (p.guns ?? 0) * 1.2 - (p.clamps ?? 0) * 0.8 - (p.escort ?? 0) + then.gap * (chase ? -4 : 5)
      if (v > best) (best = v), (pick = g)
    }
    Object.assign(f, pick)
    resolve(f)
  }
  return f
}
const splits: Station[][] = [['helm', 'guns', 'core', 'mend'], ['guns', 'core', 'helm', 'mend'], ['core', 'helm', 'mend', 'guns'], ['mend', 'core', 'guns', 'helm'], ['helm', 'mend', 'core', 'guns'], ['guns', 'guns', 'core', 'core', 'helm', 'helm'], ['helm', 'helm', 'core', 'core', 'guns', 'guns'], ['guns', 'helm', 'core', 'mend', 'core']]
const room = (level: number) => ({ level, on: true })
export const start = (kind: Start['kind'], seed: number, up = 0, given: Partial<Start> = {}): Start => ({ kind, seed, threat: up, reactor: up > 1 ? 14 : up ? 10 : 7, hull: 10, gap: 2, pointGuns: false, echo: false,
  rooms: { hangar: room(1 + (up > 1 ? 1 : 0)), medbay: room(1), comms: room(1), lab: room(1), workshop: room(up ? 1 : 0), training: room(up ? 1 : 0), stealth: room(up), reactor: room(up + 1) },
  hands: [{ name: 'Crake', good: ['helm'], rank: up }, { name: 'Baptiste', good: ['guns'], rank: up }, { name: 'Crossing', good: ['core'], rank: up }, { name: 'Doyle', good: ['mend'], rank: up }], ...given })
if (process.argv[1]?.endsWith('fight.bot.ts')) for (const kind of Object.keys(hunters) as Start['kind'][]) for (const up of [0, 1, 2]) for (const frugal of [false, true]) {
  const got: Record<string, number> = {}
  let rounds = 0, hull = 0, hurt = 0
  for (let s = 1; s < 26; s++) {
    const f = fly(engage(start(kind, s * 7919, up)), frugal)
    got[f.over ?? 'never'] = (got[f.over ?? 'never'] ?? 0) + 1
    rounds += f.round - 1, hull += f.hull, hurt += Object.values(f.rooms).filter((r) => r.hurt).length
  }
  console.log(kind.padEnd(8), up, frugal ? 'frugal' : 'dark  ', JSON.stringify(got), 'rounds', (rounds / 25).toFixed(1), 'hull', (hull / 25).toFixed(1), 'broken', (hurt / 25).toFixed(1))
}
void mostPower, theirShots, worth
