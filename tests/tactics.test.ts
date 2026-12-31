import test from 'node:test'
import assert from 'node:assert/strict'
import { fieldCells, finds, place, plans, readPlan, ways, type Site, type Way } from '../src/rules/battlefield.ts'
import { act, approach, bonus, chance, hackable, nearFinds, twists, type Twist, damage, deploy, endTurn, factors, living, notices, outcome, pack, paths, refuse, updateSight, watched, type Kind, type Tactical } from '../src/rules/tactics.ts'
import { enemy, unit } from '../src/rules/units.ts'
import { play, squad, where } from './bot.ts'

const mission = (kind: Kind, threat = 2, seed = 7) => deploy({ kind, site: where[kind], threat, seed }, squad)
// An empty floor with whoever's asked for on it.
function floor(cover: number[] = [], walls: number[] = []): Tactical {
  const t = mission('sabotage')
  Object.assign(t, { walls, cover: [...walls, ...cover], shut: [], units: [], spots: [{ pos: 279, done: false }], alarm: 1, wave: 99, log: [] })
  t.field.tanks = []
  t.field.raised = []
  return t
}
const at = (x: number, y: number) => y * 20 + x

test('every plan is the right shape, and everything on it can be walked to', () => {
  for (const site of Object.keys(plans) as Site[]) for (const turned of [false, true]) {
    for (const r of plans[site].rows) assert.equal(r.length, 20, `${site}: "${r}"`)
    assert.equal(plans[site].rows.length, 14, site)
    const { walls, low, marks } = readPlan(site, turned)
    assert.ok(marks.E.length >= 6, site + ' has room to land')
    assert.ok(marks.R.length >= 2, site + ' has a way in for reserves')
    const t = { cover: [...walls, ...low, ...marks.O] } as Tactical, cost = approach(t, [marks.E[0]])
    for (const k of 'EghLTVRA') for (const p of marks[k]) assert.ok(cost.has(p), `${site}: ${k} at ${p % 20},${Math.floor(p / 20)} is cut off`)
    for (const p of marks.O) assert.ok([1, -1, 20, -20].some((d) => cost.has(p + d)), `${site}: objective at ${p % 20},${Math.floor(p / 20)} can’t be reached`)
    for (const [id, w] of Object.entries(ways[site] ?? {})) {
      assert.equal(new Set(w.at.map((v) => place(v, turned))).size, 6, `${site} ${id}`)
      for (const v of w.at) assert.ok(cost.has(place(v, turned)), `${site}: ${id} at ${v} is blocked`)
    }
    for (const v of finds[site] ?? []) assert.ok(low.includes(place(v, turned)) && [1, -1, 20, -20].some((d) => cost.has(place(v, turned) + d)), `${site}: find at ${v}`)
  }
})
test('a mission starts quiet, unless it’s them who came to you', () => {
  for (const kind of Object.keys(where) as Kind[]) {
    const t = mission(kind)
    assert.equal(!!t.alarm, kind === 'defence' || kind === 'boarding', kind)
    assert.ok(living(t, true).length > 1)
    for (const e of living(t, true)) if (!t.alarm) for (const u of living(t, false)) assert.ok(!notices(t, e, u.pos, u), `${kind}: ${e.name} can see the landing`)
  }
})
test('each different fighter on the same target adds to the swarm', () => {
  const t = floor()
  t.units = [unit(at(4, 4), { crew: 'A', trade: 'medic' }), unit(at(4, 6), { crew: 'B', trade: 'medic' }), unit(at(4, 8), { crew: 'C', trade: 'medic' }), enemy('Titan', at(10, 6), { alert: true })]
  updateSight(t)
  const [a, b, c, e] = t.units, before = damage(t, b, e), aim = chance(t, b, e)
  act(t, a, { do: 'shoot', at: 3 })
  assert.equal(pack(t, a, e), 0, 'nobody swarms with themselves')
  assert.equal(pack(t, b, e), 1)
  assert.equal(damage(t, b, e), before + 1)
  assert.ok(chance(t, b, e) > aim)
  act(t, b, { do: 'shoot', at: 3 })
  assert.equal(pack(t, c, e), 2)
  assert.ok(factors(t, c, e).some(([what, n]) => what === 'Swarm' && n === 20))
  endTurn(t)
  assert.equal(pack(t, b, e), 0, 'it starts again every round')
})
test('a near miss grazes for half', () => {
  let grazed = 0
  for (let seed = 0; seed < 400 && !grazed; seed++) {
    const t = floor()
    t.seed = seed
    t.units = [unit(at(4, 4), { crew: 'A', power: 4, aim: 50 }), enemy('Titan', at(9, 4), { alert: true, armour: 0 })]
    act(t, t.units[0], { do: 'shoot', at: 1 })
    const cue = t.cues.find((c) => c.kind === 'fire')
    if (cue?.kind === 'fire' && cue.graze) {
      grazed++
      assert.equal(cue.dealt, 2)
    }
  }
  assert.ok(grazed)
})
test('cover only helps from the side it’s on', () => {
  const t = floor([at(8, 5)])
  t.units = [unit(at(3, 5), { crew: 'A' }), unit(at(9, 9), { crew: 'B' }), enemy('Marauder', at(9, 5), { alert: true })]
  const cover = (i: number) => factors(t, t.units[i], t.units[2]).find(([w]) => w === 'In cover')
  assert.ok(cover(0))
  assert.equal(cover(1), undefined)
  assert.ok(factors(t, t.units[1], t.units[2]).some(([w]) => w === 'Flanked'))
})
test('walls and shut doors stop shots, and opening a door lets them through', () => {
  const wall = [2, 3, 5, 6, 7].map((y) => at(8, y))
  const t = floor([], wall)
  t.shut = [at(8, 4)]
  t.units = [unit(at(4, 4), { crew: 'A' }), enemy('Marauder', at(12, 4), { alert: true })]
  assert.equal(chance(t, t.units[0], t.units[1]), 0)
  t.shut = []
  assert.ok(chance(t, t.units[0], t.units[1]) > 0)
})
test('guards look where they’re facing, and a ghost gets closer', () => {
  const t = floor()
  t.alarm = 0
  const e = enemy('Marauder', at(10, 6), { face: [-1, 0] })
  t.units = [unit(at(4, 6), { crew: 'A', trade: 'medic' }), e]
  updateSight(t)
  assert.ok(notices(t, e, at(4, 6), t.units[0]))
  assert.ok(!notices(t, e, at(4, 6), { ...t.units[0], trade: 'ghost' }))
  assert.ok(!notices(t, e, at(14, 6), t.units[0]), 'not behind')
  assert.ok(watched(t, t.units[0]).has(at(4, 6)))
})
test('a quiet knife leaves the alarm alone, a gun doesn’t, and a silencer buys one shot', () => {
  const set = (mods = 0) => {
    const t = floor()
    t.alarm = 0
    t.hush = mods
    t.units = [unit(at(4, 6), { crew: 'A', knife: 5 }), enemy('Marauder', at(5, 6), { face: [1, 0] })]
    updateSight(t)
    return t
  }
  const a = set()
  act(a, a.units[0], { do: 'knife', at: 1 })
  assert.equal(a.units[1].hp, 0)
  assert.equal(a.alarm, 0)
  const b = set()
  act(b, b.units[0], { do: 'shoot', at: 1 })
  assert.ok(b.alarm)
  const c = set(1)
  act(c, c.units[0], { do: 'shoot', at: 1 })
  assert.equal(c.alarm, 0)
})
test('somebody who goes down can be patched, carried and brought home', () => {
  const t = floor()
  t.units = [unit(at(4, 4), { crew: 'Lune', trade: 'saboteur' }), unit(at(5, 4), { crew: 'Doyle', hp: 0, bleeding: 3 }), enemy('Operator', at(19, 13), { alert: true, hp: 1 })]
  t.exits = [at(3, 4), at(2, 4)]
  assert.equal(act(t, t.units[0], { do: 'patch', at: 1 }), undefined)
  assert.ok(t.units[1].stable)
  assert.equal(act(t, t.units[0], { do: 'carry', at: 1 }), undefined)
  t.units[0].ap = 2
  act(t, t.units[0], { do: 'move', to: at(3, 4) })
  act(t, t.units[0], { do: 'leave' })
  const got = outcome(t)
  assert.deepEqual(got.fighters.map((f) => f.fate), ['home', 'home'])
})
test('anybody left behind alive is taken', () => {
  const t = floor()
  t.units = [unit(at(3, 4), { crew: 'Lune' }), unit(at(9, 4), { crew: 'Doyle', hp: 0, bleeding: 0, stable: true })]
  t.exits = [at(3, 4)]
  act(t, t.units[0], { do: 'leave' })
  assert.equal(outcome(t).fighters[1].fate, 'taken')
  assert.equal(t.over, 'away')
})
test('orders that make no sense are turned down', () => {
  const t = mission('sabotage'), u = t.units[0]
  assert.ok(refuse(t, u, { do: 'move', to: u.pos }))
  assert.ok(refuse(t, u, { do: 'slip' }))
  assert.ok(refuse(t, u, { do: 'shoot', at: 0 }))
  assert.ok(![...paths(t, u).keys()].some((p) => t.cover.includes(p)))
  assert.ok(fieldCells.length === 280)
})
test('the same seed gives the same fight', () => {
  const run = () => JSON.stringify(play(mission('heist', 3, 42)).log)
  assert.equal(run(), run())
})
test('however you get in, nobody sees you arrive', () => {
  for (const [site, all] of Object.entries(ways)) for (const way of Object.keys(all!) as Way[]) for (const threat of [1, 3, 5]) for (let seed = 0; seed < 12; seed++) {
    const kind = (Object.keys(where) as Kind[]).find((k) => where[k] === site)!, twist = (Object.keys(twists) as Twist[])[seed % 7]
    const t = deploy({ kind, site: site as Site, threat, seed: seed * 331, turned: seed % 2 > 0, way, twist }, [...squad, { ...squad[0], name: 'Pym' }, { ...squad[0], name: 'Adeyo' }])
    assert.ok(!t.alarm && living(t, true).length > 0, `${site} ${way}`)
    assert.equal(new Set(living(t, false).map((u) => u.pos)).size, 6)
    for (const e of living(t, true)) for (const u of living(t, false)) assert.ok(!notices(t, e, u.pos, u) || e.vip, `${site} ${way}: ${e.name}`)
  }
})
test('a governor can be tied up and carried out alive', () => {
  const t = floor(), a = unit(at(5, 5), { crew: 'Doyle', name: 'Doyle' }), g = enemy('Captain', at(6, 5), { vip: true, prize: true, alert: true })
  t.kind = 'assassination', t.extra = 'alive', t.exits = [at(5, 5)], t.units = [a, g]
  assert.ok(refuse(t, a, { do: 'seize', at: 1 }))
  g.hp = 3
  assert.equal(act(t, a, { do: 'seize', at: 1 }), undefined)
  assert.equal(act(t, a, { do: 'carry', at: 1 }), undefined)
  a.ap = 2
  assert.equal(bonus(t), 0)
  assert.equal(act(t, a, { do: 'leave' }), undefined)
  assert.ok(t.over === 'won' && outcome(t).extra === 1)
})
test('a stolen sled takes its driver with it', () => {
  const t = mission('convoy')
  t.extra = 'sled'
  const u = t.units[0], sled = t.spots[0].pos
  u.pos = sled - 20
  assert.deepEqual(nearFinds(t, u), [sled])
  assert.equal(act(t, u, { do: 'take', to: sled }), undefined)
  assert.ok(u.left && t.alarm && bonus(t) === 1 && !t.cover.includes(sled) && !t.cover.includes(sled + 1))
})
test('somebody who knows a guard can talk them into going home', () => {
  const t = floor(), a = unit(at(5, 5), { crew: 'Doyle', name: 'Doyle' }), b = unit(at(4, 5), { crew: 'Lune', name: 'Lune' }), g = enemy('Operator', at(7, 5), { friend: 'Doyle', face: [-1, 0] })
  t.alarm = 0, t.units = [a, b, g]
  assert.ok(!notices(t, g, a.pos, a) && notices(t, g, b.pos, b))
  assert.ok(refuse(t, b, { do: 'talk', at: 2 }))
  assert.equal(act(t, a, { do: 'talk', at: 2 }), undefined)
  assert.ok(g.gone && outcome(t).talked === 'Doyle')
})
test('staying on the air says the rest', () => {
  const t = mission('hijack')
  t.extra = 'air', t.airing = 1, t.alarm = 1, t.wave = 99
  t.units = [t.units[0]]
  t.units[0].pos = t.spots[0].pos + 20
  for (let i = 0; i < 3; i++) endTurn(t)
  assert.ok(outcome(t).done && !bonus(t))
  endTurn(t), endTurn(t)
  assert.equal(bonus(t), 1)
})
test('a slicer needs the keys to take over a walker', () => {
  const t = floor(), a = unit(at(5, 5), { crew: 'Pym', name: 'Pym', trade: 'slicer', uses: 1 }), w = enemy('Titan', at(9, 5), { alert: true })
  t.units = [a, w]
  assert.equal(hackable(t, a).length, 0)
  t.mods = { ...t.mods, keys: 1 }
  assert.equal(act(t, a, { do: 'hack', at: 1 }), undefined)
  assert.ok(!w.hostile)
})
