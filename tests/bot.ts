import { act, achieved, approach, canKnife, chance, distance, endTurn, living, nearFallen, nearHeld, nearSpots, noWayOut, notices, ours, patchable, paths, refuse, shelter, targets, damage, hackable, nearFinds, nearFriend, seizable, type Order, type Tactical, type Unit } from '../src/rules/tactics.ts'

export const squad = [{ name: 'Doyle', rank: 0, trait: 'steady' as const }, { name: 'Crake', rank: 0, trait: 'quiet' as const }, { name: 'Baptiste', rank: 0, trait: 'tough' as const }, { name: 'Lune', rank: 0, trait: 'quick' as const }]
export { sites as where } from '../src/rules/tactics.ts'
// Plays a mission about as well as somebody on their second go. For finding crashes, and for balance.
// A greedy one goes for the something extra as well.
let greedy = false
export function play(t: Tactical, rounds = 40, more = false) {
  greedy = more
  while (!t.over && t.round < rounds) {
    for (let n = 0; n < 60 && !t.over; n++) {
      const u = ours(t).find((v) => v.ap > 0)
      if (!u) break
      if (act(t, u, think(t, u))) u.ap = 0
    }
    if (!t.over) endTurn(t)
  }
  return t
}
const i = (t: Tactical, u: Unit) => t.units.indexOf(u)
function think(t: Tactical, u: Unit): Order {
  const ok = (o: Order) => (refuse(t, u, o) ? undefined : o)
  const foes = targets(t, u).sort((a, b) => value(t, u, b) - value(t, u, a))
  const knife = living(t, true).find((e) => canKnife(t, u, e) && (!e.alert || e.hp <= u.knife))
  if (knife && u.role === 'Fighter' && !u.turned && u.crew) { const o = ok({ do: 'knife', at: i(t, knife) }); if (o) return o }
  if (greedy && u.crew && !u.turned) {
    const friend = nearFriend(t, u)[0], prize = seizable(t, u)[0], find = nearFinds(t, u)[0]
    const o = (friend && ok({ do: 'talk', at: i(t, friend) })) || (prize && ok({ do: 'seize', at: i(t, prize) })) || (find !== undefined && (t.extra !== 'sled' || t.spots.filter((s) => !s.done).length < 2) && ok({ do: 'take', to: find }))
    if (o) return o
    const tied = nearFallen(t, u).find((v) => v.prize)
    if (tied && !noWayOut(t) && ok({ do: 'carry', at: i(t, tied) })) return { do: 'carry', at: i(t, tied) }
  }
  const done = achieved(t) || (t.cleared && t.kind === 'convoy')
  if ((done || u.role === 'Captive') && !noWayOut(t) && ok({ do: 'leave' })) return { do: 'leave' }
  const held = nearHeld(t, u)[0]
  if (held) return { do: 'free', at: i(t, held) }
  const spot = nearSpots(t, u)[0]
  if (spot && ok({ do: 'use', to: spot.pos })) return { do: 'use', to: spot.pos }
  const down = nearFallen(t, u)[0]
  if (down && u.crew && u.carrying < 0) { const o = ok({ do: 'patch', at: i(t, down) }) ?? (done ? ok({ do: 'carry', at: i(t, down) }) : undefined); if (o) return o }
  if (u.trade === 'medic') { const p = patchable(t, u).find((v) => v.max - v.hp > 3); const o = p && ok({ do: 'patch', at: i(t, p) }); if (o) return o }
  if (t.alarm) {
    const h = hackable(t, u)[0]
    if (h) { const o = ok({ do: 'hack', at: i(t, h) }); if (o) return o }
    if (u.trade === 'saboteur' && u.uses) for (const e of foes) if (living(t, true).filter((v) => distance(v.pos, e.pos) <= 1.5).length > 1 && !ours(t).some((v) => distance(v.pos, e.pos) <= 1.5)) { const o = ok({ do: 'blast', to: e.pos }); if (o) return o }
    if (foes[0] && (u.ap === 1 || value(t, u, foes[0]) > 2.2) && ok({ do: 'shoot', at: i(t, foes[0]) })) return { do: 'shoot', at: i(t, foes[0]) }
  }
  // Where next: the job, then the way out.
  const loose = greedy && !u.load && u.carrying < 0 && u.crew ? t.finds.filter((f) => f.by < 0 && f.pos >= 0).map((f) => f.pos) : []
  const goals = loose.length && t.units.filter((v) => v.crew).indexOf(u) < loose.length ? loose : done || (u.role === 'Captive' && !noWayOut(t)) ? t.exits : t.kind === 'prison' && t.units.some((v) => v.held) ? t.units.filter((v) => v.held).map((v) => v.pos) : t.kind === 'assassination' ? t.units.filter((v) => v.vip && v.hp > 0 && !v.gone).map((v) => v.pos) : t.airing ? [t.spots[0].pos] : t.spots.filter((s) => !s.done).map((s) => s.pos)
  const cost = approach(t, goals.length ? goals : t.exits), guards = living(t, true)
  const routes = [...paths(t, u)].filter(([p, r]) => r.length && (t.alarm || !r.some((q) => guards.some((e) => notices(t, e, q, u)))))
  const score = (p: number) => {
    const danger = t.alarm ? guards.reduce((n, e) => n + chance(t, e, { ...u, pos: p }) / 100, 0) : 0
    const shot = t.alarm ? Math.max(0, ...guards.map((e) => value(t, { ...u, pos: p }, e))) : 0
    return (noWayOut(t) ? 0 : -(cost.get(p) ?? 40) * (done ? 1 : 0.35)) - danger * 2 + shot * (done ? 0.3 : 1.4) + (guards.some((e) => shelter(t, e.pos, p)) ? 0.3 : 0)
  }
  const best = routes.map(([p]) => [score(p), p] as const).sort((a, b) => b[0] - a[0])[0]
  if (best && best[0] > score(u.pos) + 0.05) return { do: 'move', to: best[1] }
  if (foes[0] && t.alarm && ok({ do: 'shoot', at: i(t, foes[0]) })) return { do: 'shoot', at: i(t, foes[0]) }
  return ok({ do: 'hunker' }) ?? { do: 'watch' }
}
function value(t: Tactical, u: Unit, e: Unit) {
  const d = damage(t, u, e)
  return (chance(t, u, e) / 100) * (Math.min(d, e.hp) + (d >= e.hp ? 2 : 0))
}
