import { deploy, outcome, type Kind } from '../src/rules/tactics.ts'
import { play, squad, where } from './bot.ts'
// Run by hand: how often a middling player wins each kind of mission, and what it costs them.
const [way, twist] = [process.env.WAY, process.env.TWIST] as never[]
for (const kind of (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(where)) as Kind[]) console.log(kind.padEnd(14), [1, 2, 3, 4, 5].map((threat) => {
  let won = 0, dead = 0, rounds = 0, stuck = 0, loud = 0
  for (let i = 0; i < 20; i++) {
    const t = play(deploy({ kind, site: where[kind], threat, seed: i * 7919 + threat, turned: i % 2 > 0, way, twist }, squad.map((s) => ({ ...s, rank: threat - 1 })))), o = outcome(t)
    won += Number(o.done && t.over === 'won'); rounds += t.round; stuck += Number(!t.over); loud += Number(!!t.alarm)
    dead += o.fighters.filter((f) => f.fate !== 'home').length
  }
  return `${String(Math.round(won * 5)).padStart(3)}% −${(dead / 20).toFixed(1)} r${Math.round(rounds / 20)}${stuck ? ' stuck' + stuck : ''}`
}).join(' | '))
