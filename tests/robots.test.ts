import test from 'node:test'
import assert from 'node:assert/strict'
import { act, chance, deploy, endTurn, factors, type Tactical } from '../src/rules/tactics.ts'
import { enemy, unit, type Unit } from '../src/rules/units.ts'
import { squad } from './bot.ts'

const at = (x: number, y: number) => y * 20 + x
function floor(...units: Unit[]): Tactical {
  const t = deploy({ kind: 'sabotage', site: 'works', threat: 2, seed: 7 }, squad)
  Object.assign(t, { walls: [], cover: [], shut: [], units, spots: [{ pos: 279, done: false, gone: false }], alarm: 1, wave: 99, log: [] })
  t.field.tanks = []
  t.field.raised = []
  return t
}
const mine = (x: number, y: number, given: Partial<Unit> = {}) => unit(at(x, y), { crew: 'A', name: 'A', hp: 20, max: 20, ...given })
const theirs = (role: Parameters<typeof enemy>[0], x: number, y: number, given: Partial<Unit> = {}) => enemy(role, at(x, y), { alert: true, ...given })
const factor = (t: Tactical, a: Unit, b: Unit, name: string) => factors(t, a, b).find(([n]) => n === name)?.[1] ?? 0

test('a Tick runs up and goes off, and takes its friends with it if it’s shot', () => {
  const t = floor(mine(4, 4), theirs('Tick', 9, 4))
  endTurn(t)
  assert.equal(t.units[1].hp, 0)
  assert.equal(t.units[0].hp, 16)
  const s = floor(mine(2, 4, { aim: 500 }), theirs('Tick', 9, 4), theirs('Tick', 10, 4), theirs('Marauder', 11, 4))
  act(s, s.units[0], { do: 'shoot', at: 1 })
  assert.deepEqual(s.units.slice(1).map((u) => u.hp), [0, 0, 1])
  assert.equal(s.cues.filter((c) => c.kind === 'blast').length, 2)
})
test('a Tick can be switched off with a quiet knife', () => {
  const t = floor(mine(4, 4), theirs('Tick', 5, 4, { alert: false }))
  t.alarm = 0
  act(t, t.units[0], { do: 'knife', at: 1 })
  assert.equal(t.units[1].hp, 0)
  assert.equal(t.units[0].hp, 20)
})
test('Pickets aim better together', () => {
  const t = floor(mine(4, 4), theirs('Picket', 9, 4), theirs('Picket', 10, 5), theirs('Picket', 18, 13))
  assert.equal(factor(t, t.units[1], t.units[0], 'Linked'), 5)
  assert.equal(factor(t, t.units[3], t.units[0], 'Linked'), 0)
})
test('a Longarm takes a turn to charge, and loses it if it’s pinned or can’t see you', () => {
  const t = floor(mine(2, 4), theirs('Longarm', 12, 4))
  endTurn(t)
  assert.equal(t.units[1].lock, 0)
  assert.equal(t.units[0].hp, 20)
  endTurn(t)
  assert.equal(t.units[1].lock, -1)
  assert.ok(t.cues.some((c) => c.kind === 'fire' && c.actor === 1))
  t.units[1].lock = 0
  t.units[0].trade = 'gunner'
  act(t, t.units[0], { do: 'suppress', at: 1 })
  assert.equal(t.units[1].lock, -1)
})
test('anybody near a Rampart is harder to hit until it’s pinned', () => {
  const t = floor(mine(2, 4), theirs('Rampart', 8, 4), theirs('Marauder', 9, 5)), was = chance(t, t.units[0], t.units[2])
  t.units[1].suppressed = true
  assert.equal(chance(t, t.units[0], t.units[2]) - was, 20)
})
test('a Mender mends, and gets one wreck back up', () => {
  const t = floor(mine(0, 0, { range: 1 }), theirs('Mender', 12, 8), theirs('Titan', 14, 8, { hp: 0 }), theirs('Titan', 17, 12, { hp: 0 }))
  endTurn(t)
  assert.equal(t.units[2].hp, 7)
  assert.equal(t.units[1].uses, 0)
  for (let i = 0; i < 4; i++) endTurn(t)
  assert.equal(t.units[3].hp, 0)
})
test('missiles land where a Colossus marked, a turn later, unless it’s down', () => {
  const make = () => {
    const t = floor(mine(3, 4), theirs('Colossus', 12, 4, { aim: -500 }))
    t.round = 1
    endTurn(t)
    return t
  }
  const t = make()
  assert.deepEqual(t.strikes.map((s) => s.pos), [at(3, 4)])
  t.units[0].hp = 20
  t.cues = []
  endTurn(t)
  assert.ok(t.cues.some((c) => c.kind === 'blast' && c.to === at(3, 4) && c.victims.includes(0)))
  const s = make()
  s.units[1].hp = 0
  s.cues = []
  endTurn(s)
  assert.ok(!s.cues.some((c) => c.kind === 'blast'))
})
