import test from 'node:test'
import assert from 'node:assert/strict'
import { deploy, outcome, type Kind } from '../src/rules/tactics.ts'
import { play, squad, where } from './bot.ts'

test('every kind of mission can be played to an end, whatever the dice say', () => {
  for (const kind of Object.keys(where) as Kind[]) for (const threat of [1, 3, 5]) for (let seed = 1; seed < 9; seed++) {
    const t = play(deploy({ kind, site: where[kind], threat, seed: seed * 991, turned: seed % 2 > 0 }, squad))
    assert.ok(t.over || t.round >= 40)
    for (const u of t.units) assert.ok(u.hp >= 0 && !t.walls.includes(u.pos))
    outcome(t)
  }
})
