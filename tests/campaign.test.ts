import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import * as C from '../src/rules/campaign.ts'
import { faceOf, people } from '../src/rules/people.ts'
import { beats, scenes } from '../src/rules/story.ts'
import { governors, places } from '../src/rules/world.ts'
import type { Kind, Outcome } from '../src/rules/tactics.ts'

const won = (c: C.Campaign, given: Partial<Outcome> = {}): Outcome => ({ verdict: 'won', done: true, fighters: c.crew.slice(0, 4).map((m) => ({ name: m.name, hp: 6, max: 8, fate: 'home' as const, kills: 1 })), extra: 0, talked: '', shot: '', freed: [], loose: 0, loot: 2, loud: 0, tally: { kills: 4, blasts: 1, knives: 1, shots: 6, swarm: 0 }, ...given })
const op = (kind: Kind, region: string, given: Partial<C.Op> = {}): C.Op => ({ id: 900, kind, region, threat: 2, weeks: 1, supplies: 20, intel: 5, turned: false, ...given })

test('the map joins up both ways, and matches the regions on the globe', () => {
  const { order, regions } = JSON.parse(readFileSync('src/map/ostra.json', 'utf8')) as { order: string[]; regions: Record<string, { land: string[] }> }
  assert.deepEqual([...order].sort(), Object.keys(places).sort())
  // Nothing on the map shares a border without being a neighbour.
  for (const id of order) for (const n of regions[id].land) assert.ok(places[id].near.includes(n), `${id} touches ${n}`)
  for (const [id, p] of Object.entries(places)) for (const n of p.near) assert.ok(places[n]?.near.includes(id), `${id} and ${n}`)
  for (const g of governors) assert.equal(Object.values(places).filter((p) => p.governor === g.id).length, 1)
})
test('everybody has a face', () => {
  for (const p of people) assert.ok(existsSync('public/' + faceOf(p.name)), p.name)
  for (const g of governors) assert.ok(existsSync(`public/faces/face-${g.face}.webp`), g.name)
})
test('there’s always something a new crew can take on', () => {
  for (let seed = 0; seed < 200; seed++) {
    const c = C.begin(seed)
    assert.ok(c.ops.length >= 2 && c.ops.some((o) => o.threat <= 2), 'seed ' + seed)
    assert.equal(new Set(c.ops.map((o) => o.region)).size, c.ops.length)
  }
})
test('blowing up a works sets the Lattice back and slows it down', () => {
  const c = C.begin(1)
  c.lattice = 40
  const rate = C.latticeRate(c)
  C.settleJob(c, op('sabotage', 'shallows'), won(c))
  assert.equal(c.lattice, 35)
  assert.ok(C.latticeRate(c) < rate)
  assert.ok(!C.region(c, 'shallows').has.includes('factory'))
})
test('somebody taken can be got back out', () => {
  const c = C.begin(2), name = c.crew[0].name
  C.settleJob(c, op('heist', 'shallows'), won(c, { fighters: [{ name, hp: 0, max: 8, fate: 'taken', kills: 0 }, { name: c.crew[1].name, hp: 8, max: 8, fate: 'home', kills: 0 }] }))
  assert.ok(!c.crew.some((m) => m.name === name))
  C.endWeek(c)
  assert.ok(c.ops.some((o) => o.kind === 'prison' && o.captives?.includes(name)))
  C.settleJob(c, c.ops.find((o) => o.kind === 'prison')!, won(c, { freed: [name] }))
  assert.ok(c.crew.some((m) => m.name === name))
  assert.equal(c.taken.length, 0)
})
test('a cell nobody helps is gone at the end of the week', () => {
  const c = C.begin(3)
  c.ops.push(op('defence', 'cairns'))
  C.endWeek(c)
  assert.equal(C.region(c, 'cairns').cell, undefined)
})
test('at full signature they come for the ship, and running costs you', () => {
  const c = C.begin(4)
  c.signature = 99
  C.settleJob(c, op('heist', 'shallows'), won(c))
  assert.equal(c.patrol?.kind, 'cutter')
  const hull = c.hull
  C.flee(c)
  assert.ok(!c.patrol && c.hull === hull - 3 && c.signature < 50)
})
test('rooms need power, and turning one off gives it back', () => {
  const c = C.begin(5)
  c.supplies = 9999
  while (!C.upgrade(c, 'lab'));
  while (!C.upgrade(c, 'medbay'));
  assert.ok(C.powerUsed(c) <= C.powerOf(c))
  assert.equal(C.upgrade(c, 'stealth'), 'Not enough power')
  C.toggle(c, 'lab')
  assert.equal(C.upgrade(c, 'stealth'), undefined)
  assert.equal(C.toggle(c, 'lab'), 'Not enough power')
})
test('the word can only go out once five regions are ready, and winning ends the war', () => {
  const c = C.begin(6)
  assert.ok(C.rise(c))
  for (const r of c.regions.slice(0, C.risingNeeds)) (r.cell = { strength: 6, secrecy: 5, loyalty: 5, stance: 'low', leader: '', weeks: 3 }), (r.unrest = 70)
  assert.equal(C.rise(c), undefined)
  const core = c.ops.find((o) => o.kind === 'core')!
  C.settleJob(c, core, won(c))
  assert.equal(c.ending, 'free')
})
test('the war is lost when the Lattice is finished or the ship is', () => {
  const a = C.begin(7), b = C.begin(8)
  a.lattice = 99.5
  C.endWeek(a)
  assert.equal(a.ending, 'lattice')
  b.hull = 2
  b.patrol = { kind: 'cutter' }
  C.flee(b)
  assert.equal(b.ending, 'ship')
})
test('a save comes back as it was, and nonsense doesn’t load', () => {
  const c = C.begin(9)
  C.endWeek(c)
  assert.deepEqual(C.load(C.save(c)), JSON.parse(JSON.stringify(c)))
  for (const bad of [null, '', '{}', '{"version":1}', 'no']) assert.equal(C.load(bad), undefined)
})
test('numbers stay in range through a long, quiet war', () => {
  for (let seed = 0; seed < 25; seed++) {
    const c = C.begin(seed, 1)
    while (!c.ending && c.week < 60) {
      if (c.dilemma) C.choose(c, seed % 2 ? 1 : 0)
      if (c.patrol) C.flee(c)
      for (const r of c.regions) if (!r.cell && !C.found(c, r.id)) C.order(c, r.id, 'recruit')
      C.endWeek(c)
      assert.ok(c.supplies >= 0 && c.intel >= 0)
      for (const r of c.regions) {
        assert.ok(r.grip >= 0 && r.grip <= 100 && r.unrest >= 0 && r.unrest <= 100 && r.garrison >= 1 && r.garrison <= 5)
        if (r.cell) assert.ok(r.cell.strength >= 1 && r.cell.strength <= 10 && r.cell.secrecy >= 0 && r.cell.loyalty >= 0)
      }
    }
    assert.ok(c.ending, 'doing nothing loses')
  }
})
test('the story comes in order, and only once you’ve earned it', () => {
  const c = C.begin(11)
  C.settleStrike(c)
  assert.ok(!c.opening && c.story.queue[0].id === 'landed')
  const next = () => c.ops.find((o) => o.story)
  assert.equal(next(), undefined)
  for (let i = 0; i < 3; i++) C.settleJob(c, op('heist', 'shallows'), won(c))
  assert.equal(next()?.story, 'post')
  // Make a mess of it, and it comes back later.
  C.settleJob(c, next()!, won(c, { done: false }))
  assert.equal(next(), undefined)
  C.endWeek(c), C.endWeek(c)
  assert.equal(next()?.story, 'post')
  C.settleJob(c, next()!, won(c))
  assert.equal(next(), undefined)
  for (const id of ['shallows', 'greenwater']) c.regions.find((r) => r.id === id)!.cell = { strength: 3, secrecy: 9, loyalty: 5, stance: 'low', leader: '', weeks: 0 }
  C.settleJob(c, op('sabotage', 'shallows'), won(c))
  assert.equal(next()?.story, 'works')
  assert.equal(C.extraOf(c, op('sabotage', 'shallows')), 'orderbook')
  C.settleJob(c, next()!, won(c, { extra: 2 }))
  assert.ok(C.truth(c) && c.minds === 2 && C.extraOf(c, op('sabotage', 'shallows')) === 'minds')
  C.settleJob(c, op('prison', 'cairns'), won(c))
  assert.ok(next()?.story === 'ward' && next()!.captives!.includes('Baek'))
  C.settleJob(c, next()!, won(c, { freed: ['Baek'] }))
  assert.ok(c.crew.some((m) => m.name === 'Baek'))
  assert.deepEqual(c.story.done, beats.map((b) => b.id))
})
test('every scene can be told, whoever’s left to tell it', () => {
  const c = C.begin(12)
  for (const crew of [c.crew, []]) for (const governor of [true, false]) {
    c.crew = crew
    if (!governor) for (const r of c.regions) r.governor = ''
    for (const [id, s] of Object.entries(scenes)) for (const l of s.lines(c, 'Meridian')) {
      assert.ok(l.says && !/undefined/.test(l.says), id)
      if (l.face) assert.ok(existsSync('public/' + l.face), l.face)
    }
  }
})
test('scouting and cells open other ways in', () => {
  const c = C.begin(13), o = op('sabotage', 'shallows'), open = () => C.waysIn(c, o).filter((w) => !w.no).map((w) => w.id)
  assert.deepEqual(open(), ['front'])
  o.way = 'cell'
  assert.equal(C.missionOf(c, o).way, undefined)
  assert.equal(C.scout(c, o), undefined)
  C.region(c, 'shallows').cell = { strength: 3, secrecy: 5, loyalty: 5, stance: 'low', leader: '', weeks: 0 }
  assert.deepEqual(open(), ['front', 'side', 'cell'])
  assert.equal(C.missionOf(c, o).way, 'cell')
  c.intel = 0
  assert.ok(C.scout(c, op('heist', 'cairns')))
})
test('sending children with messages comes back to you', () => {
  const c = C.begin(14)
  C.settleStrike(c)
  c.dilemma = { id: 'boy', region: 'cairns', who: '' }
  C.choose(c, 1)
  for (let i = 0; i < 9 && (c.dilemma as { id: string } | undefined)?.id !== 'caught'; i++) {
    c.dilemma = undefined
    C.region(c, 'cairns').cell!.secrecy = 10
    c.ops = c.ops.filter((o) => o.kind !== 'defence')
    C.endWeek(c)
    C.region(c, 'cairns').cell ??= { strength: 5, secrecy: 9, loyalty: 9, stance: 'low', leader: '', weeks: 0 }
  }
  assert.equal(c.dilemma?.id, 'caught')
})
test('a war from before the story still loads', () => {
  const c = JSON.parse(C.save(C.begin(15)))
  c.version = 1
  for (const k of ['opening', 'story', 'tally', 'minds', 'captured', 'tipped', 'later']) delete c[k]
  const back = C.load(JSON.stringify(c))!
  assert.ok(back && !back.opening)
  for (let i = 0; i < 4 && !back.ending; i++) (back.dilemma = undefined), C.endWeek(back)
})
test('a war from before the planet was Ostra keeps its regions', () => {
  const c = C.begin(16)
  c.regions[0].grip = 7
  const old = C.save(c).replace('"version":3', '"version":2').replaceAll('"longshelf"', '"pacifica"').replaceAll('"cairns"', '"andes"')
  const back = C.load(old)!
  assert.deepEqual(back.regions, c.regions)
})
test('each branch opens for what you bring home, and not before', () => {
  const c = C.begin(16), deep = (b: C.Branch) => C.studiable(c).some((t) => t.deep && t.branch === b)
  C.settleStrike(c)
  c.known.push('plates', 'optics', 'cipher', 'skin', 'presses')
  for (const b of ['concord', 'synth', 'krell', 'people'] as const) assert.ok(!deep(b), b)
  assert.ok(C.study(c, 'servos'))
  C.settleJob(c, op('convoy', 'shallows'), won(c))
  assert.ok(deep('concord') && !deep('synth'))
  c.story.done.push('works')
  C.settleJob(c, op('sabotage', 'shallows'), won(c, { extra: 1 }))
  assert.ok(deep('synth') && !deep('krell'))
  c.patrol = { kind: 'cutter' }
  C.flee(c)
  assert.ok(deep('krell') && c.story.queue.some((q) => q.id === 'graveyard') && !deep('people'))
  for (const r of c.regions.slice(0, 3)) r.cell = { strength: 3, secrecy: 9, loyalty: 7, stance: 'low', leader: '', weeks: 0 }
  C.settleJob(c, op('heist', 'glassdesert'), won(c))
  assert.ok(deep('people'))
  for (const t of C.techs) if (t.needs) assert.equal(C.techs.find((v) => v.id === t.needs)?.branch, t.branch, t.id)
})
test('the new techs do what they say', () => {
  const c = C.begin(17)
  C.settleStrike(c)
  c.opened.push('krell')
  c.known.push('skin', 'cold'), (c.studying = 'shell'), (c.progress = 6), (c.hull = 10)
  C.endWeek(c)
  assert.ok(c.known.includes('shell') && c.hull === 13 && C.maxHull(c) === 13)
  c.supplies = 100, c.patrol = { kind: 'cutter' }
  C.flee(c)
  assert.ok(c.hull === 12 && c.supplies === 90 && c.signature === 20)
  // The Shallows touch the High Cairns, and the High Cairns touch Greenwater.
  const far = C.region(c, 'greenwater'), was = far.unrest
  C.settleJob(c, op('hijack', 'shallows'), won(c))
  assert.equal(far.unrest, was)
  c.known.push('radio')
  C.settleJob(c, op('hijack', 'shallows'), won(c))
  assert.equal(far.unrest, was + 6)
})
