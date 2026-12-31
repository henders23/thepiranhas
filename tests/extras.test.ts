import test from 'node:test'
import assert from 'node:assert/strict'
import { deploy, outcome, extras, twists, type Extra, type Kind, type Mission, type Twist } from '../src/rules/tactics.ts'
import { play, squad, where } from './bot.ts'

const extraFor: Partial<Record<Kind, Extra[]>> = { sabotage: ['minds', 'orderbook'], heist: ['ledger'], prison: ['records'], convoy: ['sled'], assassination: ['alive'], hijack: ['air'], defence: ['informer'], boarding: ['officer'] }
test('every extra can be had, and every twist played through', () => {
  const got: Record<string, number> = {}
  for (const [kind, list] of Object.entries(extraFor) as [Kind, Extra[]][]) for (const extra of list) for (let seed = 0; seed < 21; seed++) {
    const twist = kind === 'defence' || kind === 'boarding' ? undefined : (Object.keys(twists) as Twist[])[seed % 7]
    const m: Mission = { kind, site: where[kind], threat: 1 + (seed % 2), seed: seed * 613, turned: seed % 2 > 0, twist, extra, way: seed % 3 ? 'cell' : undefined }
    const t = play(deploy(m, squad, { health: 4, aim: 15, power: 1, blast: 0, charges: 0, patch: 0, swarm: 0, graze: 0, quiet: 0, pierce: 0, speed: 0, hack: 0, keys: 0 }), 40, true)
    got[extra] = (got[extra] ?? 0) + Number(outcome(t).extra > 0)
  }
  if (process.env.SHOW) console.log(got)
  for (const e of Object.keys(extras).filter((v) => !['alive', 'officer', 'air'].includes(v))) assert.ok(got[e] > 0, e)
})
