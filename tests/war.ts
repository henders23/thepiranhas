import { begin, boarders, canRise, cells, choose, endWeek, fit, found, hire, jobsAWeek, labRate, missionOf, modsOf, order, ready, rise, scout, settleJob, settleStrike, waysIn, squadFor, squadSize, studiable, study, train, upgrade, type Campaign, type Op, type RoomId } from '../src/rules/campaign.ts'
import { person } from '../src/rules/people.ts'
import { deploy, outcome } from '../src/rules/tactics.ts'
import { play } from './bot.ts'

// Plays a whole war without much imagination.
const build: RoomId[] = ['training', 'stealth', 'comms', 'hangar', 'reactor', 'workshop', 'lab', 'medbay', 'stealth', 'hangar', 'reactor', 'workshop', 'training', 'lab', 'comms']
let greedy = false
export function job(c: Campaign, op: Op) {
  const have = new Set<string>(), sorted = c.crew.filter((m) => fit(c, m)).sort((a, b) => b.rank - a.rank), team = []
  for (const m of [...sorted].filter((m) => !have.has(person(m.name).trade) && have.add(person(m.name).trade)).concat(sorted)) if (!team.includes(m) && team.length < squadSize(c)) team.push(m)
  if (team.length < 3) return false
  if (greedy) {
    if (c.intel > 30) scout(c, op)
    op.way = waysIn(c, op).findLast((w) => !w.no)?.id
  }
  const names = team.map((m) => m.name), t = play(deploy(missionOf(c, op), squadFor(c, names), modsOf(c)), 26, greedy), o = outcome(t)
  settleJob(c, op, o)
  return o.done
}
export function war(seed: number, easy = 0, weeks = 45, more = true) {
  greedy = more
  const c = begin(seed, easy), won = [0, 0]
  let plan = 0
  settleStrike(c)
  while (!c.ending && c.week < weeks) {
    if (c.dilemma) choose(c, c.supplies > 60 ? 0 : 1)
    while (c.crew.length < 8 && c.pool.some((p) => !hire(c, p.name)));
    while (plan < build.length && c.supplies > 60 && !upgrade(c, build[plan])) plan++
    if (!c.studying && studiable(c)[0]) study(c, studiable(c)[0].id)
    if (cells(c).length < 9) for (const r of [...c.regions].sort((a, b) => b.unrest - a.unrest)) if (!r.cell && !found(c, r.id)) break
    for (const r of cells(c)) order(c, r.id, r.cell!.secrecy < 3 || r.garrison > 4 ? 'low' : r.cell!.strength < 6 || r.unrest < 60 ? 'recruit' : 'sabotage')
    const idle = c.crew.filter((m) => !fit(c, m) && !m.busy)[0] ?? (c.crew.length > 6 ? c.crew.at(-1) : undefined), pupil = cells(c).find((r) => r.cell!.strength < 6)
    if (idle && pupil) train(c, pupil.id, idle.name)
    if (canRise(c) && c.lattice > 45) { rise(c); won[1]++; won[0] += Number(job(c, c.ops.at(-1)!)) }
    for (let n = 0; n < jobsAWeek && !c.ending; n++) {
      const op = [...c.ops].filter((o) => o.threat < 4 || o.kind === 'defence').sort((a, b) => (b.kind === 'defence' ? 9 : b.kind === 'sabotage' ? 2 : 0) - b.threat - ((a.kind === 'defence' ? 9 : a.kind === 'sabotage' ? 2 : 0) - a.threat))[0]
      if (!op) break
      won[1]++
      won[0] += Number(job(c, op))
      if (c.raid && !c.ending) job(c, boarders(c)) || (c.raid = false)
    }
    if (!c.ending) endWeek(c)
    if (c.raid && !c.ending) job(c, boarders(c)) || (c.raid = false)
  }
  return { c, won }
}
if (process.argv[1]?.endsWith('war.ts')) for (const s of process.argv.slice(2)) {
  const { c, won } = war(+s * 7717, 0)
  console.log(`seed ${s} week ${c.week} ${c.ending ?? 'still going'} · jobs ${won.join('/')} · lattice ${Math.round(c.lattice)} · grip ${c.history.filter((_, i) => i % 6 === 0).map((h) => h.grip + '/' + h.lattice).join(' ')} · ready ${c.regions.filter(ready).length} cells ${cells(c).length} · dead ${c.dead.length} hull ${c.hull} money ${c.supplies} story ${c.story.done.join('+') || 'none'} minds ${c.minds} known ${c.known.length} lab ${labRate(c)}`)
}
