import { fieldCells, fieldWidth } from '../rules/battlefield.ts'
import { person, faceOf, trades } from '../rules/people.ts'
import { act, achieved, airtime, blastTiles, canKnife, chance, convoyLeft, damage, distance, endTurn, factors, grazeBand, hackable, holdFor, living, bonus, extras, nearFallen, nearFinds, nearFriend, nearHeld, nearSpots, noWayOut, outcome, pack, patchable, paths, present, quota, refuse, seizable, spotted, throwRange, twists, visible, watched, type Cue, type Order, type Outcome, type Tactical, type Unit } from '../rules/tactics.ts'
import { profiles } from '../rules/units.ts'
import { verdict } from '../engine/impact.ts'
import { cueSound, music, play } from '../audio.ts'
import { BattleView } from '../view/battle.ts'
import { el, icon, on } from './dom.ts'

type Mode = 'move' | 'shoot' | 'suppress' | 'blast' | 'hack' | 'patch' | 'knife' | 'carry'
type Button = { id: string; name: string; tip: string; key: string; no?: string; run: () => void; on?: boolean; hot?: boolean }

export class MissionScreen {
  readonly root = el('section', 'mission')
  private view: BattleView
  private mode: Mode = 'move'
  private aim = -1
  private over = -1
  private labels: HTMLElement[] = []
  private closed = false
  private cards: string = ''
  constructor(private t: Tactical, private done: (o: Outcome) => void, private help: () => void) {
    this.root.innerHTML = `
      <canvas></canvas><div class="heads"></div><div class="words"></div>
      <header class="mission-top"><div class="goal"></div><div class="state"></div>
        <div class="mission-menu"><button data-do="turn-left" aria-label="Turn left">${icon('left')}</button><button data-do="turn-right" aria-label="Turn right">${icon('right')}</button><button data-do="graphics" aria-label="Graphics quality"></button><button data-do="help">Help</button></div></header>
      <div class="target" hidden></div><div class="squad"></div>
      <div class="orders"><div class="tip" role="status"></div><div class="bar"></div></div>
      <button class="end-turn"><b>End turn</b><span></span></button><div class="banner" hidden></div><div class="wait"><b>Dropping in</b></div>`
    this.view = new BattleView(this.q('canvas') as HTMLCanvasElement)
    this.view.onCue = (cue, stage) => this.cue(cue, stage)
    this.view.onFrame = () => this.place()
    this.listen()
    this.picture()
  }
  private picture() {
    const c = this.view.quality.choice
    this.q('[data-do="graphics"]').textContent = 'Graphics: ' + c
  }
  begin() {
    this.view.show(this.t)
    music(this.t.alarm ? 'reckoning' : 'squad')
    this.select(this.t.selected, false)
    const ready = setInterval(() => {
      if (!this.view.ready) return
      clearInterval(ready)
      this.q('.wait').remove()
      this.say(quota[this.t.kind].title, quota[this.t.kind].brief, 3200)
      const odd = this.t.twist && twists[this.t.twist]
      if (odd) setTimeout(() => !this.closed && this.say(odd[0], odd[1] + '.', 3600), 3400)
    }, 100)
  }
  private q = (s: string) => this.root.querySelector(s) as HTMLElement
  private get u() {
    return this.t.units[this.t.selected]
  }
  private get mine() {
    return living(this.t, false).filter((u) => u.crew || u.role === 'Captive')
  }

  // ---- Giving orders ----
  private order(o: Order) {
    const { t } = this
    if (this.closed || this.locked) return
    const alarm = t.alarm, no = act(t, this.u, o)
    if (no) return this.tip(no, true)
    this.mode = 'move'
    this.aim = -1
    this.after(alarm)
    if (!t.over && (!living(t, false).includes(this.u) || this.u.ap < 1)) this.next()
  }
  private after(alarm: number) {
    const { t } = this
    this.view.refresh()
    if (!alarm && t.alarm) {
      play('alert', 0.5)
      music('reckoning')
      setTimeout(() => this.say('Alarm', t.log.findLast((l) => /all know|heard that|know where from/.test(l)) ?? 'They all know now', 2200, true), 300)
    }
    this.draw()
    if (t.over) this.finish()
  }
  private locked = false
  private end() {
    const { t } = this
    if (this.locked || this.closed || t.over) return
    this.locked = true
    this.mode = 'move'
    this.aim = -1
    const alarm = t.alarm, from = t.log.length
    const wait = Math.max(0, this.view.busy ? 500 : 0)
    setTimeout(() => {
      endTurn(t)
      this.after(alarm)
      const go = () => {
        if (this.closed) return
        if (this.view.busy) return void setTimeout(go, 60)
        this.locked = false
        const news = t.log.slice(from).filter((l) => /more of them|dead|got away|On the air|console|gone out|is out|Still talking|That’s all|moving|down for/.test(l))
        if (news.length && !(!alarm && t.alarm)) this.say(news.at(-1)!, '', 1800)
        const next = t.units.indexOf(this.mine[0])
        if (!this.mine.includes(this.u)) t.selected = Math.max(0, next)
        this.select(t.selected)
      }
      go()
    }, wait)
    this.draw()
  }
  private finish() {
    if (this.closed) return
    this.closed = true
    const o = outcome(this.t)
    const go = () => {
      if (this.view.busy) return void setTimeout(go, 80)
      play(o.done && this.t.over === 'won' ? 'victory' : 'defeat', 0.5)
      this.say(this.t.over === 'won' ? 'Done' : this.t.over === 'away' ? 'Away' : 'Lost', '', 9000)
      setTimeout(() => {
        this.view.stop()
        removeEventListener('keydown', this.keys)
        this.done(o)
      }, 1500)
    }
    go()
  }
  private select(i: number, look = true) {
    const { t } = this
    if (i < 0 || !t.units[i]) return
    t.selected = i
    this.mode = 'move'
    this.aim = -1
    if (look) this.view.focus(t.units[i].pos)
    this.draw()
  }
  private next(by = 1) {
    const list = this.mine.filter((u) => u.ap > 0)
    if (!list.length) return this.draw()
    const at = this.t.units.indexOf(this.u), all = list.map((u) => this.t.units.indexOf(u))
    this.select(by > 0 ? all.find((i) => i > at) ?? all[0] : all.findLast((i) => i < at) ?? all.at(-1)!)
  }

  // ---- What they can do ----
  private marks(mode: Mode): Unit[] {
    const { t, u } = this
    if (mode === 'shoot' || mode === 'suppress') return living(t, true).filter((e) => spotted(t, e.pos) && chance(t, u, e) > 0).sort((a, b) => chance(t, u, b) - chance(t, u, a))
    if (mode === 'hack') return hackable(t, u)
    if (mode === 'patch') return patchable(t, u).filter((v) => !refuse(t, u, { do: 'patch', at: t.units.indexOf(v) }))
    if (mode === 'knife') return living(t, true).filter((e) => canKnife(t, u, e))
    if (mode === 'carry') return nearFallen(t, u)
    return []
  }
  private buttons(): Button[] {
    const { t, u } = this, list: Button[] = []
    if (!u || u.hostile) return list
    const aimed = (mode: Mode, name: string, tip: string, key: string, none: string, hot = false) => {
      const at = this.marks(mode), no = u.ap < 1 ? 'No actions left' : at.length ? refuse(t, u, { do: mode as 'shoot', at: t.units.indexOf(at[0]) }) : none
      list.push({ id: mode, name, tip, key, no, on: this.mode === mode, hot, run: () => this.enter(mode, at) })
    }
    const plain = (o: Order, name: string, tip: string, key: string, hot = false) => list.push({ id: o.do, name, tip, key, no: refuse(t, u, o), hot, run: () => this.order(o) })
    const spot = nearSpots(t, u)[0], held = nearHeld(t, u)[0]
    if (spot && !(t.kind === 'hijack' && t.airing)) plain({ do: 'use', to: spot.pos }, { heist: 'Empty it', hijack: 'Broadcast', strike: 'Let it go' }[t.kind as string] ?? 'Plant charge', 'Do what you came for', 'F', true)
    const find = nearFinds(t, u)[0], caught = seizable(t, u)[0], friend = nearFriend(t, u)[0]
    if (find !== undefined) plain({ do: 'take', to: find }, extras[t.extra!].take!, extras[t.extra!].brief, 'G', true)
    if (caught) plain({ do: 'seize', at: t.units.indexOf(caught) }, 'Tie them up', `Take ${caught.name} alive`, 'G', true)
    if (friend) plain({ do: 'talk', at: t.units.indexOf(friend) }, 'Talk to them', 'They used to know each other', 'T', true)
    if (held) plain({ do: 'free', at: t.units.indexOf(held) }, 'Cut loose', `Free ${held.name}`, 'F', true)
    if (t.exits.includes(u.pos) && !noWayOut(t) && achieved(t)) plain({ do: 'leave' }, 'Leave', 'Get out', 'L', true)
    if (u.gone) return list
    aimed('shoot', 'Fire', `${u.power} damage. Ends their turn`, '1', 'Nobody in sight')
    aimed('knife', 'Knife', t.alarm ? `${u.knife} damage` : 'Silent, if they haven’t seen you', '2', 'Nobody next to you', !t.alarm && this.marks('knife').some((e) => !e.alert))
    if (u.crew) {
      const left = u.uses < 90 ? ` · ${u.uses} left` : ''
      if (u.trade === 'saboteur') list.push({ id: 'blast', name: 'Satchel', tip: 'Goes through armour and cover. Everybody hears it' + left, key: '3', no: u.ap < 1 ? 'No actions left' : u.uses < 1 ? 'No satchels left' : undefined, on: this.mode === 'blast', run: () => this.enter('blast', []) })
      if (u.trade === 'ghost') plain({ do: 'slip' }, 'Vanish', 'Nobody can see them until next turn' + left, '3')
      if (u.trade === 'gunner') aimed('suppress', 'Pin down', 'They can’t move, and they aim worse', '3', 'Nobody in sight')
      if (u.trade === 'slicer') aimed('hack', 'Slice', (t.mods.keys ? 'Take over any machine' : 'Take over a small machine') + left, '3', 'No machine in reach')
      if (u.trade === 'medic') aimed('patch', 'Patch up', 'Heals, and gets the dying on their feet' + left, '3', 'Nobody hurt next to you')
      else if (nearFallen(t, u).some((v) => v.bleeding > 0)) aimed('patch', 'Stop the bleeding', 'They’ll live, but they’ll need carrying', '4', 'Nobody in reach', true)
    }
    plain({ do: 'watch' }, 'Overwatch', 'Shoot the first thing that moves', '5')
    plain({ do: 'hunker' }, 'Hunker', '25 harder to hit until next turn', '6')
    if (u.carrying >= 0) plain({ do: 'drop' }, 'Put down', 'Put them down', '7')
    else if (nearFallen(t, u).length) aimed('carry', 'Carry', 'Slower, and both hands full', '7', 'Nobody to carry')
    if (t.exits.includes(u.pos) && !noWayOut(t) && !achieved(t)) plain({ do: 'leave' }, 'Leave', 'Go now, without finishing the job', 'L')
    return list
  }
  private enter(mode: Mode, at: Unit[]) {
    if (this.mode === mode) {
      if (this.aim >= 0 && mode !== 'blast') return this.confirm()
      this.mode = 'move'
      this.aim = -1
    } else {
      this.mode = mode
      this.aim = at.length ? this.t.units.indexOf(at[0]) : -1
      if (this.aim >= 0 && (mode === 'knife' || mode === 'carry') && at.length === 1) return this.confirm()
      if (this.aim >= 0) this.view.focus(at[0].pos)
    }
    play('click', 0.3)
    this.draw()
  }
  private confirm() {
    if (this.aim >= 0 && this.mode !== 'move' && this.mode !== 'blast') this.order({ do: this.mode as 'shoot', at: this.aim })
  }
  private click(p: number) {
    if (this.locked || this.closed || p < 0) return
    const { t, u } = this, there = t.units.findIndex((v) => v.pos === p && present(v) && v.hp > 0 && !v.carried && (!v.hostile || spotted(t, p))), v = t.units[there]
    if (this.mode === 'blast') return this.order({ do: 'blast', to: p })
    if (this.mode !== 'move') {
      const marks = this.marks(this.mode), at = marks.find((m) => m.pos === p)
      if (at) {
        const i = t.units.indexOf(at)
        if (this.aim === i) return this.confirm()
        this.aim = i
        return this.draw()
      }
      this.mode = 'move'
      this.aim = -1
    }
    if (v && !v.hostile && !v.held) return this.select(there, false)
    if (v?.hostile) {
      const mode = canKnife(t, u, v) && !v.alert ? 'knife' : 'shoot'
      if (!this.marks(mode).includes(v)) return this.tip('No shot from here', true)
      this.mode = mode
      this.aim = there
      return this.draw()
    }
    if (p !== u.pos) this.order({ do: 'move', to: p })
    else this.draw()
  }

  // ---- Drawing it ----
  private draw() {
    const { t, u } = this, title = quota[t.kind], left = this.mine.filter((v) => v.ap > 0).length
    const mark = (ok: boolean, words: string) => `<li class="${ok ? 'ok' : ''}">${words}</li>`
    const goals: string[] = [], n = t.spots.filter((s) => s.done).length
    if (t.kind === 'sabotage' || t.kind === 'core') goals.push(mark(n === t.spots.length, `Charges planted ${n} of ${t.spots.length}`))
    if (t.kind === 'convoy') goals.push(mark(n === t.spots.length, `Sleds wrecked ${n} of ${t.spots.length}`), t.cleared ? mark(false, 'The rest got away') : mark(n === t.spots.length, `They move off in ${convoyLeft(t)}`))
    if (t.kind === 'heist') goals.push(mark(n > 1, `Strongboxes emptied ${n} of ${t.spots.length}. Two will do`))
    if (t.kind === 'prison') goals.push(mark(achieved(t), `Prisoners out ${t.units.filter((v) => v.role === 'Captive' && v.left).length} of ${t.units.filter((v) => v.role === 'Captive').length}`))
    if (t.kind === 'assassination') goals.push(mark(achieved(t), t.units.some((v) => v.vip && v.gone) ? `${t.units.find((v) => v.vip)!.name} got away` : `Kill ${t.units.find((v) => v.vip)?.name}`))
    if (t.kind === 'hijack') goals.push(mark(t.airing > airtime, !t.airing ? 'Reach the console' : t.airing > airtime ? 'It went out' : `Stay within 3 of the console. ${airtime + 1 - t.airing} more`))
    if (t.kind === 'strike') goals.push(mark(n === t.spots.length, `Clamps off ${n} of ${t.spots.length}`))
    if (t.extra) {
      const got = t.finds.filter((f) => f.by >= 0).length, bound = t.units.some((v) => v.prize && !v.hostile)
      const now = t.extra === 'minds' ? ` ${got} of ${t.finds.length}` : bound ? (noWayOut(t) ? '. Got them' : '. Now carry them out') : got && !bonus(t) ? '. Now get it home' : t.extra === 'air' && t.airing > airtime && t.airing <= airtime + 2 ? `. ${airtime + 3 - t.airing} more` : ''
      goals.push(`<li class="extra${bonus(t) || (noWayOut(t) && bound) ? ' ok' : ''}">${extras[t.extra].title}${now}</li>`)
    }
    if (noWayOut(t)) goals.push(mark(false, `Hold for ${Math.max(1, holdFor - t.round + 1)} more`))
    else goals.push(mark(false, `${t.kind === 'strike' ? 'Everybody aboard' : 'Everybody out'} · ${t.units.filter((v) => v.left && v.crew).length} away`))
    this.q('.goal').innerHTML = `<h2>${title.title}</h2><ul>${goals.join('')}</ul>${t.kind === 'strike' ? `<p class="hint">${this.hint()}</p>` : ''}`
    const next = Math.max(1, t.wave - t.round + 1)
    this.q('.state').innerHTML = t.alarm ? `<b class="loud">Alarm</b><span>${t.cleared ? 'No more coming' : `More of them in ${next}`}</span>` : `<b class="quiet">Hidden</b><span>Stay out of the red</span>`
    if (t.twist) this.q('.state').innerHTML += `<small title="${twists[t.twist][1]}">${twists[t.twist][0]}</small>`
    this.root.classList.toggle('alarm', !!t.alarm)
    // Cards.
    const cards = t.units.map((v, i) => {
      if (v.hostile && !v.turned) return ''
      if (!v.crew && !v.freed && !v.turned) return ''
      const gone = v.left ? 'Away' : !v.hp ? (v.bleeding ? `Dying · ${v.bleeding}` : v.stable ? 'Out cold' : 'Dead') : v.held ? 'Locked up' : ''
      return `<button class="card${i === t.selected ? ' on' : ''}${gone ? ' out' : ''}${v.ap < 1 ? ' spent' : ''}" data-unit="${i}">
        ${v.crew ? `<img src="${faceOf(v.crew)}" alt="">` : '<i></i>'}<span><b>${v.name}</b><small>${gone || (v.crew ? trades[person(v.crew).trade].name : v.turned ? 'Ours for now' : 'Freed')}</small><em style="--hp:${(v.hp / v.max) * 100}%"></em></span>
        <u>${'<s></s>'.repeat(Math.max(0, v.ap))}</u></button>`
    }).join('')
    if (cards !== this.cards) this.q('.squad').innerHTML = this.cards = cards
    // Orders.
    const list = this.locked ? [] : this.buttons()
    this.q('.bar').innerHTML = list.map((b, i) => `<button data-i="${i}" class="${b.on ? 'on' : ''}${b.hot ? ' hot' : ''}" ${b.no ? 'aria-disabled="true"' : ''}><kbd>${b.key}</kbd>${icon(b.id)}<b>${b.name}</b></button>`).join('')
    this.q('.end-turn span').textContent = this.locked ? 'Their turn' : left ? `${left} can still act` : 'Everybody’s done'
    this.q('.end-turn').classList.toggle('go', !left && !this.locked)
    ;(this.q('.end-turn') as HTMLButtonElement).disabled = this.locked
    this.tip(this.mode === 'blast' ? 'Pick where it lands' : u && list.length ? `<b>${u.name}</b> ${u.hp} of ${u.max} health · ${u.ap} action${u.ap === 1 ? '' : 's'}` : '')
    this.target()
    this.ground()
    this.heads()
  }
  // The first fight explains itself as it goes.
  private hint() {
    const { t, u } = this
    if (!t.alarm) {
      if (this.marks('knife').some((e) => !e.alert)) return 'They haven’t seen you. A knife is silent.'
      if (nearSpots(t, u).length) return 'That’s a clamp. Letting it go wakes everybody, so get the others close to the ramp first.'
      return t.round < 2 ? 'Click a tile to move. Everybody gets two actions. Red tiles are where a guard is looking.' : 'Come up behind a guard and use a knife, or walk round them. The clamps are at the top and bottom of the ship.'
    }
    if (achieved(t)) return t.exits.includes(u.pos) ? 'You’re on the ramp. Press Leave.' : 'She’s loose. Get everybody to the green tiles and press Leave.'
    if (living(t, true).some((e) => (t.bites[t.units.indexOf(e)] ?? []).length === 1)) return 'Send somebody else at the same target. Each different fighter hits it harder. That’s the swarm.'
    return 'End a move beside something solid. More of them come every couple of turns, so don’t stay to win.'
  }
  private ground() {
    const { t, u } = this
    if (this.locked || this.closed || !u || u.hostile) return this.view.overlay({ danger: new Set(t.strikes.flatMap((s) => blastTiles(s.pos, 1.5))) })
    const reach = u.ap > 0 && this.mode === 'move' && !u.suppressed ? paths(t, u) : undefined, near = reach?.get(this.over)
    const danger = this.mode === 'blast' && this.over >= 0 && distance(u.pos, this.over) <= throwRange && visible(t, u.pos, this.over) ? blastTiles(this.over, 1.5) : [], marked = t.strikes.flatMap((s) => blastTiles(s.pos, 1.5))
    const todo = t.units.filter((v) => v.held).map((v) => v.pos).concat(t.airing ? [] : t.spots.filter((s) => !s.done && !(t.kind === 'convoy' && t.cleared)).map((s) => s.pos))
    this.view.overlay({
      reach: this.mode === 'blast' ? new Set(fieldCells.filter((p) => distance(u.pos, p) <= throwRange && !t.walls.includes(p) && visible(t, u.pos, p))) : reach && new Set([u.pos, ...reach.keys()]),
      watch: watched(t, u), danger: new Set([...danger, ...marked]), path: near?.length ? near : undefined, exits: noWayOut(t) ? [] : t.exits, marks: todo,
      bonus: t.finds.filter((f) => f.by < 0).map((f) => f.pos).concat(t.units.filter((v) => (v.mole || v.friend || (v.prize && !v.vip)) && v.hostile && v.hp > 0 && present(v) && spotted(t, v.pos) && !(v.friend && v.alert)).map((v) => v.pos)),
      at: this.aim >= 0 ? t.units[this.aim].pos : this.over,
    })
  }
  private target() {
    const { t, u } = this, box = this.q('.target'), hovered = this.over >= 0 ? t.units.findIndex((v) => v.hostile && v.hp > 0 && present(v) && v.pos === this.over && spotted(t, v.pos)) : -1
    const i = this.aim >= 0 ? this.aim : hovered, e = t.units[i]
    box.hidden = !e || !u || !e.hostile
    if (box.hidden) return
    const note = e.friend && !e.alert ? `Knows ${e.friend}. They can get within 2 tiles, unseen, and talk.` : e.mole ? 'Knows everybody in the cell by name.' : e.prize && !e.vip ? 'Worth more alive.' : e.vip ? 'The one you came for.' : profiles[e.role as keyof typeof profiles]?.note ?? ''
    const odds = chance(t, u, e), swarm = pack(t, u, e)
    const graze = Math.min(100 - odds, grazeBand(t, u))
    box.innerHTML = `<h3>${e.name}</h3><p class="hp">${e.hp} of ${e.max} health${e.armour ? ` · ${e.armour} armour` : ''}${e.alert ? '' : ' · hasn’t seen you'}</p><p>${note}</p>` +
      (this.mode === 'knife' ? `<div class="odds"><b>${e.alert ? '100%' : 'Silent'}</b><span>${e.alert ? `${u.knife + swarm} damage` : 'Drops nearly anybody'}</span></div>` : this.mode === 'hack' ? '<div class="odds"><b>Yours</b><span>for three turns</span></div>' : odds ? `<div class="odds"><b>${odds}%</b><span>${damage(t, u, e)} damage<br>${graze}% to graze</span></div>
        ${swarm ? `<p class="swarm">Swarm ×${swarm + 1}: +${swarm} damage</p>` : ''}<dl>${factors(t, u, e).map(([w, n]) => `<dt>${w}</dt><dd class="${n < 0 ? 'less' : ''}">${n > 0 && w !== 'Aim' ? '+' : ''}${n}</dd>`).join('')}</dl>` : '<p class="less">No shot from here</p>') +
      (this.aim >= 0 ? `<button class="go" data-do="confirm">${{ shoot: 'Fire', suppress: 'Pin them down', hack: 'Slice it', knife: 'Knife them' }[this.mode as string] ?? 'Do it'}</button>` : '')
  }
  private heads() {
    const { t } = this, box = this.q('.heads')
    while (this.labels.length < t.units.length) this.labels.push(box.appendChild(el('div', 'head')))
    t.units.forEach((u, i) => {
      const h = this.labels[i], down = !u.hp
      h.className = `head${u.hostile ? ' foe' : ''}${i === this.aim ? ' aimed' : ''}`
      h.dataset.show = String(present(u) && !u.carried && (!down || (!u.hostile && (u.bleeding > 0 || u.stable))) && (!u.hostile || spotted(t, u.pos)))
      const swarm = u.hostile && u.hp ? (t.bites[i] ?? []).length : 0
      h.innerHTML = down ? `<b>${u.bleeding ? `Dying · ${u.bleeding}` : u.prize ? 'Tied up' : 'Out cold'}</b>` : `${swarm ? `<u>×${swarm + 1}</u>` : ''}${u.lock >= 0 ? '<i>charging</i>' : t.units.some((e) => e.hostile && e.hp > 0 && e.lock === i) ? '<i class="marked">in its sights</i>' : u.watch ? '<i>watching</i>' : u.suppressed ? '<i>pinned</i>' : u.guard ? '<i>hunkered</i>' : u.unseen ? '<i>unseen</i>' : u.friend && u.hostile && !u.alert ? `<i>knows ${u.friend}</i>` : u.mole ? '<i>informer</i>' : u.vip || u.leader ? `<i>${u.vip ? 'target' : 'officer'}</i>` : ''}<span>${Array.from({ length: Math.min(u.max, 20) }, (_, k) => `<s class="${k < u.hp ? '' : 'off'}"></s>`).join('')}</span>`
    })
  }
  private place() {
    this.labels.forEach((h, i) => {
      const at = h.dataset.show === 'true' ? this.view.head(i) : undefined
      h.style.display = at ? '' : 'none'
      if (at) h.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-100%)`
    })
  }
  private cue(cue: Cue, stage: 'start' | 'land') {
    cueSound(this.t, cue, stage)
    if (stage !== 'land') return
    if (cue.kind === 'fire') this.word(cue.target, verdict(cue), cue.hit)
    if (cue.kind === 'heal' && cue.label) this.word(cue.target, cue.label, true)
    if (cue.kind === 'blast') for (const v of cue.victims) this.word(v, cue.down.includes(v) ? 'Down' : 'Hit', true)
  }
  private word(i: number, text: string, big: boolean) {
    const u = this.t.units[i], at = u && this.view.project({ x: (u.pos % fieldWidth) - (fieldWidth - 1) / 2, y: 1.2, z: Math.floor(u.pos / fieldWidth) - 6.5 })
    if (!at) return
    const w = this.q('.words').appendChild(el('b', big ? 'big' : '', text))
    w.style.left = at.x + 'px'
    w.style.top = at.y + 'px'
    setTimeout(() => w.remove(), 1300)
  }
  private tip(text: string, wrong = false) {
    const tip = this.q('.tip')
    tip.innerHTML = text
    tip.classList.toggle('wrong', wrong)
    if (wrong) play('ui-denied', 0.3)
  }
  private bannerAt = 0
  private say(title: string, text: string, ms: number, bad = false) {
    const b = this.q('.banner')
    b.innerHTML = `<b>${title}</b>${text ? `<span>${text}</span>` : ''}`
    b.className = 'banner' + (bad ? ' bad' : '')
    b.hidden = false
    clearTimeout(this.bannerAt)
    this.bannerAt = setTimeout(() => (b.hidden = true), ms) as never
  }

  // ---- Hands ----
  private keys = (e: KeyboardEvent) => {
    if (this.closed || document.querySelector('dialog[open]')) return
    const k = e.key.toLowerCase(), move: Record<string, [number, number]> = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }
    if (move[k]) this.view.pan(move[k][0] * 0.09, move[k][1] * 0.09)
    else if (k === 'q') this.view.turn(Math.PI / 4)
    else if (k === 'e') this.view.turn(-Math.PI / 4)
    else if (k === 'tab') this.next(e.shiftKey ? -1 : 1)
    else if (k === 'escape') (this.mode = 'move'), (this.aim = -1), this.draw()
    else if (k === 'enter' || k === ' ') this.aim >= 0 ? this.confirm() : k === 'enter' ? this.end() : 0
    else {
      const b = this.locked ? undefined : this.buttons().find((v) => v.key.toLowerCase() === k)
      if (!b) return
      b.no ? this.tip(b.no, true) : b.run()
    }
    e.preventDefault()
  }
  private listen() {
    const canvas = this.view.canvas
    addEventListener('keydown', this.keys)
    let down: { x: number; y: number; moved: boolean; turn: boolean } | undefined
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      down = { x: e.clientX, y: e.clientY, moved: false, turn: e.button === 2 }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y
        if (!down.moved && Math.hypot(dx, dy) < 7) return
        down = { ...down, x: e.clientX, y: e.clientY, moved: true }
        down.turn ? this.view.turn(-dx * 0.006) : this.view.pan(-dx / canvas.clientHeight, -dy / canvas.clientHeight)
        return
      }
      this.hover(this.view.pick(e.clientX, e.clientY))
    })
    const up = (e: PointerEvent) => {
      if (down && !down.moved && e.type === 'pointerup') down.turn ? ((this.mode = 'move'), (this.aim = -1), this.draw()) : this.click(this.view.pick(e.clientX, e.clientY))
      down = undefined
    }
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    canvas.addEventListener('wheel', (e) => (e.preventDefault(), this.view.zoom(Math.exp(e.deltaY * 0.0011))), { passive: false })
    on(this.root, '.end-turn', () => this.end())
    on(this.root, '[data-unit]', (b) => {
      const i = Number(b.dataset.unit), v = this.t.units[i]
      living(this.t, false).includes(v) ? this.select(i) : present(v) && this.view.focus(v.pos)
    })
    on(this.root, '[data-i]', (b) => {
      const v = this.buttons()[Number(b.dataset.i)]
      v?.no ? this.tip(v.no, true) : v?.run()
    })
    this.q('.bar').addEventListener('pointerover', (e) => {
      const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null, v = b && this.buttons()[Number(b.dataset.i)]
      if (v) this.tip(`<b>${v.name}</b> ${v.no ?? v.tip}`)
    })
    on(this.root, '[data-do]', (b) => {
      const what = b.dataset.do
      if (what === 'confirm') this.confirm()
      if (what === 'help') this.help()
      if (what === 'graphics') {
        const all = ['auto', 'high', 'medium', 'low'] as const
        this.view.graphics(all[(all.indexOf(this.view.quality.choice) + 1) % all.length])
        this.picture()
      }
      if (what === 'turn-left') this.view.turn(Math.PI / 4)
      if (what === 'turn-right') this.view.turn(-Math.PI / 4)
    })
  }
  private hover(p: number) {
    if (p === this.over) return
    this.over = p
    this.target()
    this.ground()
  }
}
