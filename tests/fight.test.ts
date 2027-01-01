import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/rules/campaign.ts'
import { engage, foresee, give, harmOf, hunters, most, poolOf, resolve, shut, spare, stationList, type Fight, type Start } from '../src/rules/fight.ts'
import { deploy, living } from '../src/rules/tactics.ts'
import { fly, start } from './fight.bot.ts'

const fight = (kind: Start['kind'], given: Partial<Start> = {}) => engage(start(kind, 5, 0, given))
const set = (f: Fight, helm: number, guns: number, core: number, mend: number) => Object.assign(f.power, { helm, guns, core, mend })
test('what you’re shown is what happens', () => {
  for (let seed = 0; seed < 12; seed++) {
    const f = engage(start('hunter', seed)), copy = structuredClone(f), { events, then } = foresee(f)
    assert.deepEqual(f, copy)
    assert.deepEqual(resolve(f), events)
    assert.deepEqual(f, then)
  }
})
test('shutting a room gives you its power, and a broken reactor takes some away', () => {
  const f = fight('hunter'), was = poolOf(f)
  assert.equal(spare(f), 0)
  assert.ok(give(f, 'helm', 1))
  shut(f, 'lab')
  assert.equal(poolOf(f), was + 1)
  assert.ok(f.rooms.lab.shut)
  assert.equal(give(f, 'helm', 1), undefined)
  shut(f, 'lab')
  assert.ok(spare(f) >= 0)
  f.rooms.reactor.hurt = true
  assert.equal(poolOf(f), Math.max(1, was - 2))
  assert.equal(most(f, 'mend'), 2)
})
test('every station that goes for the same thing makes it worse for them', () => {
  const f = fight('hunter')
  set(f, 2, 2, 2, 0)
  f.helm = 'run', f.core = 'hide'
  const one = harmOf(f).harm
  f.core = 'jam'
  const two = harmOf(f).harm
  f.helm = 'pass'
  const three = harmOf(f).harm
  assert.ok(two > one && three - two > two - one)
})
test('the first hit breaks a room and hurts whoever’s in it, and the rest go into the hull', () => {
  const f = fight('hunter')
  set(f, 0, 0, 0, 0)
  f.plan[0] = { do: 'fire', room: 'hangar' }
  resolve(f)
  assert.ok(f.rooms.hangar.hurt)
  assert.equal(f.hull, 10 - (hunters.hunter.shots - 1))
  assert.ok(f.pain.Baptiste > 0)
  const g = fight('hunter', { echo: true })
  g.plan[0] = { do: 'fire', room: 'hangar' }, g.echoing = true
  resolve(g)
  assert.ok(!g.rooms.hangar.hurt && g.hull === 10 && !g.echo)
})
test('clamps only hold up close, and you get one round to cut them before they’re aboard', () => {
  const far = fight('hunter', { gap: 3 })
  set(far, 0, 0, 0, 0)
  far.plan[0] = { do: 'clamp' }
  resolve(far)
  assert.ok(far.gap === 2 && !far.held)
  for (const cut of [true, false]) {
    const f = fight('cutter', { gap: 1 })
    set(f, 0, 0, 0, 0)
    f.plan[0] = { do: 'clamp' }
    resolve(f)
    assert.ok(f.held > 0 && f.plan[0].do === 'board' && !f.over)
    set(f, 0, 0, 0, cut ? 4 : 0)
    resolve(f)
    assert.equal(f.over, cut ? undefined : 'boarded')
  }
})
test('a picket that gets its message out has told everybody, and jamming stops it', () => {
  for (const jam of [true, false]) {
    const f = fight('picket')
    f.core = jam ? 'jam' : 'hide'
    for (let i = 0; i < 3; i++) set(f, 4, 0, 1, 0), (f.plan[0] = { do: 'call' }), (f.gap = 2), resolve(f)
    assert.equal(f.over === 'reported', !jam)
  }
})
test('they’d rather take the ship than sink it', () => {
  const f = fight('hunter', { hull: 3 })
  set(f, 0, 0, 0, 0)
  f.plan[0] = { do: 'fire', room: 'lab' }
  resolve(f)
  assert.ok(f.hull === 2 && f.over === 'boarded' && f.held === 3)
})
test('every fight ends, and doesn’t take all night', () => {
  for (const kind of Object.keys(hunters) as Start['kind'][]) for (let seed = 1; seed < 6; seed++) {
    const f = fly(engage(start(kind, seed * 31, seed % 3)), seed % 2 > 0)
    assert.ok(f.over && f.round < 20, `${kind} ${seed}`)
    assert.ok(f.hull > 0 && stationList.every((s) => f.power[s] >= 0))
  }
})
test('nobody finds a quiet ship, and a bright one gets found', () => {
  let quiet = 0, bright = 0
  for (let seed = 0; seed < 40; seed++) for (const loud of [false, true]) {
    const c = C.begin(seed)
    C.settleStrike(c)
    c.week = 5, c.signature = loud ? 92 : 30
    C.endWeek(c)
    if (c.patrol) loud ? bright++ : quiet++
  }
  assert.ok(!quiet && bright > 5, `${quiet} ${bright}`)
})
test('hiding costs a week in the rooms, and running still works', () => {
  let hid = 0
  for (let seed = 0; seed < 20; seed++) {
    const c = C.begin(seed)
    c.patrol = { kind: 'picket' }, c.signature = 50
    if (C.hide(c)) hid++, assert.ok(!c.patrol && c.signature === 40)
    assert.equal(C.labRate(c), 0)
    c.patrol = undefined
    C.endWeek(c)
    assert.equal(C.labRate(c), 2)
  }
  assert.ok(hid > 3 && hid < 17, String(hid))
})
test('with Listening in you hear them a week early, and can go quiet', () => {
  const c = C.begin(3)
  c.known.push('listen'), (c.week = 6), (c.due = 'hunter'), (c.signature = 20)
  C.endWeek(c)
  assert.ok(!c.patrol && !c.due)
  c.due = 'hunter', c.signature = 80
  C.endWeek(c)
  assert.ok(c.patrol?.kind === 'hunter' && C.fightOf(c).gap === 3)
})
test('what breaks in a fight stays broken, and being boarded puts them where the clamps were', () => {
  const c = C.begin(12)
  c.patrol = { kind: 'cutter' }
  const f = C.fightOf(c)
  f.rooms.lab.hurt = true, f.over = 'boarded', f.held = 1, f.pain[f.crew.guns] = 99
  C.settleFight(c, f)
  assert.ok(c.rooms.lab.hurt && C.labRate(c) === 0 && !c.patrol && c.boarded?.clamps === 1)
  assert.ok(C.healthOf(c, c.crew.find((m) => m.name === f.crew.guns)!) > c.crew.find((m) => m.name === f.crew.guns)!.hurt)
  c.supplies = 20
  assert.equal(C.mendRoom(c, 'lab'), undefined)
  assert.equal(C.labRate(c), 2)
  const op = C.boarders(c), names = c.crew.filter((m) => C.fit(c, m)).slice(0, 4).map((m) => m.name)
  for (let seed = 0; seed < 6; seed++) for (const clamps of [1, 2, 3]) {
    const t = deploy({ ...C.missionOf(c, { ...op, clamps }), seed, turned: seed % 2 > 0 }, C.squadFor(c, names))
    assert.ok(t.entries.length >= clamps * 2 && t.entries.length <= clamps * 3)
    assert.equal(living(t, true).length, clamps + 1)
    assert.equal(new Set(t.units.map((u) => u.pos)).size, t.units.length)
    assert.ok(t.units.every((u) => !t.cover.includes(u.pos)))
  }
})
test('a war from before there were ship fights can still be found', () => {
  const c = JSON.parse(C.save(C.begin(4)))
  delete c.lastSeen, delete c.stroud
  c.raid = true
  const d = C.load(JSON.stringify(c))!
  assert.ok(d.patrol?.kind === 'cutter' && d.lastSeen === 0 && !('raid' in d))
})
test('every practice fight can be flown to an end, and none of them starts half broken', () => {
  for (const kind of Object.keys(hunters) as Start['kind'][]) for (let seed = 1; seed < 5; seed++) {
    const f = C.practice(kind, seed * 7919)
    assert.ok(spare(f) >= 0 && stationList.every((s) => f.crew[s]) && Object.values(f.rooms).every((r) => !r.hurt))
    assert.ok(fly(f).over)
  }
})
