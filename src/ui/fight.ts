import { aboard, callsNeeded, dodge, echo, foresee, gaps, give, harmOf, hunters, lateBy, most, partNames, poolOf, post, resolve, shut, skill, spare, stationList, stations, theirPace, theirShots, worth, wrecked, type Core, type Event, type Fight, type Helm, type Move, type Part, type Station } from '../rules/fight.ts'
import { rooms, type RoomId } from '../rules/campaign.ts'
import { faceOf, person, trades } from '../rules/people.ts'
import { music, play } from '../audio.ts'
import { SkirmishView } from '../view/skirmish.ts'
import { el, on } from './dom.ts'

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
const roomName = (id: RoomId) => (id === 'comms' ? 'comms' : `the ${rooms[id].name.toLowerCase()}`)
const partName = (p: Part) => (p === 'escort' ? 'the other hunter' : `their ${partNames[p].toLowerCase()}`)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export class FightScreen {
  readonly root = el('section', 'fight')
  private view: SkirmishView
  private busy = false
  private closed = false
  private picking?: Station
  constructor(private f: Fight, private done: (f: Fight) => void, private bolt: () => void, private help: () => void) {
    this.root.innerHTML = `<canvas></canvas><div class="marks"></div><div class="words"></div>
      <header class="fight-top"><div class="foe"></div><div class="track"></div><div class="mission-menu"><button data-do="bolt">${f.kind === 'picket' ? 'Let it go' : 'Run for it'}</button><button data-do="help">Help</button></div></header>
      <div class="caption" role="status" hidden></div>
      <div class="deck"><div class="next"></div><div class="posts"></div><div class="then"></div></div><div class="wait"><b>All hands</b></div>`
    this.view = new SkirmishView(this.q('canvas') as HTMLCanvasElement, f)
    this.view.onFrame = () => this.place()
    this.view.onEvent = (e) => this.tell(e)
    on(this.root, 'button', (b) => this.press(b))
    // Anywhere else hurries things along.
    this.q('canvas').addEventListener('click', () => this.busy && this.view.hurry())
    addEventListener('keydown', this.keys)
    this.draw()
    const wait = setInterval(() => {
      if (!this.view.ready) return
      clearInterval(wait)
      this.q('.wait').remove()
      this.say(`${hunters[f.kind].brief}`, 5200)
    }, 80)
    music('reckoning')
    play('alert', 0.4)
  }
  private q = (s: string) => this.root.querySelector(s) as HTMLElement
  close() {
    this.closed = true
    removeEventListener('keydown', this.keys)
    this.view.close()
    this.root.remove()
  }
  private keys = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]') || this.closed) return
    const n = Number(e.key)
    if (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button')) this.busy ? this.view.hurry() : this.go()
    else if (n >= 1 && n <= 4 && !this.busy) this.power(stationList[n - 1], 1)
    else if ('!"£$@#'.includes(e.key) && !this.busy) this.power(stationList[{ '!': 0, '"': 1, '@': 1, '£': 2, '#': 2, $: 3 }[e.key]!], -1)
  }
  private power(s: Station, by: number) {
    const no = give(this.f, s, by)
    play(no ? 'ui-denied' : 'click', 0.3)
    if (no) this.say(no, 2400)
    this.draw()
  }
  private press(b: HTMLElement) {
    const { f } = this, d = b.dataset
    if (d.do === 'help') return this.help()
    if (this.busy) return this.view.hurry()
    if (d.do === 'bolt') return this.bolt()
    if (d.do === 'go') return this.go()
    if (d.power) return this.power(d.power as Station, Number(d.by))
    play('click', 0.3)
    if (d.helm) f.helm = d.helm as Helm
    if (d.core) f.core = d.core as Core
    if (d.mark) f.mark = d.mark as Part
    if (d.room) f.rooms[d.room as RoomId].hurt ? (f.mend = d.room as RoomId) : shut(f, d.room as RoomId)
    if (d.echo) echo(f)
    if (d.who) this.picking = this.picking === d.who ? undefined : (d.who as Station)
    if (d.hand) post(f, this.picking!, d.hand), (this.picking = undefined)
    this.draw()
  }
  private async go() {
    if (this.busy || this.closed) return
    this.busy = true
    this.picking = undefined
    this.root.classList.add('playing')
    play('confirm', 0.4)
    const events = resolve(this.f)
    if (events.length) await this.view.play(events)
    if (this.closed) return
    this.busy = false
    this.root.classList.remove('playing')
    this.draw()
    if (!this.f.over) return
    this.busy = true
    const end = { away: 'They’ve lost us', crippled: 'That’s them finished', boarded: 'They’re aboard', reported: 'They’ve told everybody' }[this.f.over]
    this.say(end, 1900)
    play(this.f.over === 'boarded' ? 'boarding' : this.f.over === 'reported' ? 'alert' : 'victory', 0.45)
    setTimeout(() => !this.closed && this.done(this.f), 1900)
  }

  // ---- What's happening ----
  private tell(e: Event) {
    const cue = { swarm: 'rotary', shot: 'pulse', move: 'pulse', clamp: 'boarding', cut: 'blast', mend: 'repair', call: 'radio', echo: 'upgrade' }[e.kind]
    if (e.kind !== 'move') play(cue, 0.4)
    if (e.kind === 'shot' && e.hits) setTimeout(() => play('blast', 0.45), 350)
    if (e.kind === 'swarm' && e.broke) setTimeout(() => play('collapse', 0.5), 500)
    this.say(this.words(e) + '.', 0)
  }
  // Said while it happens, and also before it does.
  private words(e: Event): string {
    switch (e.kind) {
      case 'swarm': return `${e.by.length > 2 ? 'All three of us go' : e.by.length > 1 ? 'Two stations go' : 'We go'} for ${partName(e.at)}. ${e.harm} damage${e.broke ? `, and ${e.at === 'hull' ? 'that’s the end of them' : e.at === 'escort' ? 'it’s gone' : 'they’re finished'}` : ''}`
      case 'shot': return !e.hits ? `They miss ${roomName(e.at as RoomId)}` : `They hit ${roomName(e.at as RoomId)} ${times(e.hits)}${e.broke ? '. It’s out' : ''}${e.crew ? `, and ${e.crew} loses ${e.hurt} health` : ''}${e.hits > Number(!!e.broke) ? `. ${e.hits - Number(!!e.broke)} hull` : ''}`
      case 'move': return this.f.kind === 'picket' ? (e.to < e.from ? `We gain on them. ${gaps[e.to]}` : e.to === 4 ? 'They get away' : `They pull ahead. ${gaps[e.to]}`) : e.to > e.from ? (e.to === 4 ? 'We lose them' : `We pull away. ${gaps[e.to]}`) : `They get nearer. ${gaps[e.to]}`
      case 'clamp': return e.on ? `${e.on} clamp${e.on > 1 ? 's hold' : ' holds'}. Cut ${e.on > 1 ? 'them' : 'it'} next round, or they come aboard` : 'Their clamps don’t reach'
      case 'cut': return `We cut ${e.n} clamp${e.n > 1 ? 's' : ''} loose`
      case 'mend': return `${cap(roomName(e.room))} is working again`
      case 'call': return e.jammed ? 'They call it in, and nobody hears' : `They call it in. ${e.n} of ${callsNeeded}`
      case 'echo': return 'They shoot at the echo'
    }
  }
  private plan(m: Move) {
    const { f } = this, shots = theirShots(f)
    switch (m.do) {
      case 'fire': return shots ? `Fire at ${roomName(m.room!)}, ${times(shots)}` : 'Fire, if they had anything to fire'
      case 'close': return 'Close in, faster than usual'
      case 'clamp': return 'Launch their clamps'
      case 'board': return 'Come aboard'
      case 'away': return 'Make a run for it'
      case 'call': return 'Call it in'
    }
  }
  private timer = 0
  private say(text: string, ms: number) {
    const c = this.q('.caption')
    c.textContent = text
    c.hidden = false
    clearTimeout(this.timer)
    if (ms) this.timer = window.setTimeout(() => (c.hidden = true), ms)
  }

  // ---- Drawing ----
  private draw() {
    if (this.closed) return
    const { f } = this, k = hunters[f.kind], chase = f.kind === 'picket', { events, then } = foresee(f), m = f.plan[0]
    if (!this.busy) this.q('.caption').hidden = true
    this.q('.foe').innerHTML = `<h2>${k.name}</h2><p>${chase ? 'Take it apart before it gets away' : f.kind === 'cruiser' ? 'Get to Gone. That’s all' : 'Get to Gone, or take it apart'}</p><p class="hull">Our hull <b class="${f.hull < 5 ? 'bad' : ''}">${f.hull}</b>${f.hull <= 5 && !chase ? ` <small>At ${wrecked}, they board us</small>` : ''}</p>`
    this.q('.track').innerHTML = `<ol>${gaps.map((g, i) => `<li class="${(f.held ? 0 : f.gap) === i ? 'on' : ''}${i === (chase ? 0 : 4) ? ' best' : ''}${i === (chase ? 4 : 0) ? ' theirs' : ''}" ${(f.held ? 0 : f.gap) === i ? 'aria-current="step"' : ''}>${g}</li>`).join('')}</ol><p>Round ${f.round}${chase ? ` · Message ${f.calls}/${callsNeeded}` : ''}${lateBy(f) && !chase ? ' · <b class="bad">Others have joined in</b>' : ''}</p>`
    // What they'll do, and what we're doing about it.
    const evade = dodge(f), fire = m.do === 'fire'
    this.q('.next').innerHTML = `<h3>They’re about to</h3><p class="plan">${this.plan(m)}</p>
      <dl><dt>Their speed</dt><dd>${theirPace(f)}</dd><dt>Ours</dt><dd>${f.helm === 'run' ? worth(f, 'helm') : f.helm === 'weave' ? Math.floor(worth(f, 'helm') / 2) : 0}</dd>${fire ? `<dt>Shots we dodge</dt><dd>${Math.min(evade, theirShots(f))} of ${theirShots(f)}</dd>` : ''}</dl>
      ${f.rooms.comms.on && !f.rooms.comms.hurt ? `<p class="less-loud"><b>After that:</b> ${this.plan(f.plan[1]).toLowerCase()}, probably</p>` : '<p class="less-loud">With comms on, you’d see the round after this too</p>'}
      ${f.echo && fire ? `<button data-echo="1" class="${f.echoing ? 'on' : ''}" aria-pressed="${f.echoing}">Ghost echo <small>One use</small></button>` : ''}`
    this.q('.posts').innerHTML = `<div class="pool"><b>${spare(f)}</b> of ${poolOf(f)} power spare <small>Shut a room on the ship for more</small></div>${stationList.map((s, i) => this.card(s, i)).join('')}${this.picking ? this.choose(this.picking) : ''}`
    const { harm, by } = harmOf(f), lines = events.map((e) => `<li class="${this.tone(e)}">${this.words(e)}</li>`)
    this.q('.then').innerHTML = `<h3>If you do that</h3><ul>${lines.join('') || '<li>Nothing much changes</li>'}${then.over && then.over !== 'away' ? `<li class="${then.over === 'crippled' ? 'good' : 'bad'}">${{ crippled: 'We win', boarded: 'They board us', reported: 'Everybody knows where we are', away: '' }[then.over]}</li>` : ''}</ul>${by.length < 2 && harm ? '<p class="less-loud">Jam or go in close as well, and it hurts more</p>' : ''}<button class="main" data-do="go">Go</button>`
    this.marks()
  }
  private tone(e: Event) {
    if (e.kind === 'shot') return e.hits ? 'bad' : 'good'
    if (e.kind === 'move') return (e.to > e.from) === (this.f.kind !== 'picket') ? 'good' : 'bad'
    if (e.kind === 'clamp') return e.on ? 'bad' : 'good'
    return e.kind === 'call' && !e.jammed ? 'bad' : 'good'
  }
  private card(s: Station, i: number) {
    const { f } = this, d = stations[s], who = f.crew[s], hurt = f.rooms[d.room].hurt, chase = f.kind === 'picket', w = worth(f, s)
    const mode = (attr: string, now: string, list: [string, string, string][]) => `<div class="modes">${list.map(([id, name, tip]) => `<button data-${attr}="${id}" class="${now === id ? 'on' : ''}" aria-pressed="${now === id}" title="${tip}">${name}</button>`).join('')}</div>`
    const does = {
      helm: mode('helm', f.helm, [['run', chase ? 'Chase' : 'Run', 'All our speed goes on distance'], ['weave', 'Weave', 'Half our speed, and dodge some shots'], ['pass', 'Go in', 'Get closer, and help hit whatever you’ve marked']]),
      guns: `<p>Aimed at <b>${partName(f.mark)}</b>. Click part of their ship to change it</p>`,
      core: mode('core', f.core, [['hide', 'Hide us', 'They miss more'], ['jam', 'Jam them', 'Helps hit whatever you’ve marked, and stops messages getting out']]),
      mend: `<p>${f.held ? `Cuts ${Math.min(f.held, Math.floor(w / 2))} of ${f.held} clamps` : `Mends ${w > 5 ? 'two rooms' : w > 2 ? 'a room' : 'nothing. Needs 3'}`}</p>`,
    }[s]
    return `<article class="post${hurt ? ' hurt' : ''}"><header><button class="who-at" data-who="${s}" title="${d.suits}. Click to change">${who ? `<img src="${faceOf(who)}" alt="">` : '<i></i>'}<span><b>${d.name}</b><small>${who ? `${who}, ${trades[person(who).trade].name.toLowerCase()}, +${skill(f, s)}` : 'Nobody'}${f.pain[who] ? ` <em class="bad">−${f.pain[who]}</em>` : ''}</small></span></button></header>
      <div class="power"><button data-power="${s}" data-by="-1" aria-label="Less power to ${d.system.toLowerCase()}">−</button><span class="cells" title="${i + 1} adds power">${Array.from({ length: 4 }, (_, n) => `<i class="${n < f.power[s] ? 'on' : n >= most(f, s) ? 'no' : ''}"></i>`).join('')}</span><button data-power="${s}" data-by="1" aria-label="More power to ${d.system.toLowerCase()}">+</button><b class="worth">${w}</b></div>${does}</article>`
  }
  private choose(s: Station) {
    const { f } = this
    return `<div class="hands"><h3>${stations[s].name} <small>${stations[s].suits}</small></h3><div>${f.hands.map((h) => `<button data-hand="${h.name}" class="${f.crew[s] === h.name ? 'on' : ''}"><img src="${faceOf(h.name)}" alt=""><b>${h.name}</b><small>+${1 + Number(h.good.includes(s)) + Number(h.rank > 1)}</small></button>`).join('')}</div></div>`
  }
  // Labels that ride on the ships.
  private marks() {
    const { f } = this, aim = f.plan[0].do === 'fire' ? f.plan[0].room : undefined
    const theirs = (Object.keys(f.whole) as Part[]).map((p) => {
      const n = f.parts[p] ?? 0, whole = f.whole[p]!
      return `<button data-mark="${p}" data-tag="${p}" class="label foe-part${f.mark === p ? ' on' : ''}" ${n ? '' : 'disabled'} aria-pressed="${f.mark === p}"><b>${partNames[p]}</b><span class="left"><i style="width:${(n / whole) * 100}%"></i></span><small>${n ? `${n}/${whole}` : 'Finished'}</small></button>`
    })
    const ours = (Object.keys(f.rooms) as RoomId[]).filter((id) => f.rooms[id].level || f.rooms[id].hurt || id === aim || stationList.some((s) => stations[s].room === id)).map((id) => {
      const r = f.rooms[id], on = r.on && !r.hurt, works = r.level > 0 && id !== 'reactor'
      return `<button data-room="${id}" data-tag="${id}" class="label ours${r.hurt ? ' hurt' : on || !works ? '' : ' dim'}${id === aim ? ' aimed' : ''}${f.mend === id ? ' on' : ''}" ${works || r.hurt ? '' : 'disabled'} title="${r.hurt ? 'Mend this one first' : works ? `${on ? `Shut it for ${r.level} power. It stays shut this week` : 'Switch it back on'}. ${aboard[id] ?? 'No use in a fight'}` : ''}"><b>${rooms[id].name}</b>${r.hurt ? '<small>Out</small>' : works ? `<small>${on ? `${r.level} power` : 'Shut'}</small>` : ''}</button>`
    })
    this.q('.marks').innerHTML = theirs.concat(ours).join('')
    this.sizes = ([...this.q('.marks').children] as HTMLElement[]).map((t) => t.offsetWidth)
    this.place()
  }
  private sizes: number[] = []
  private place() {
    const list = [...this.q('.marks').children] as HTMLElement[], used: { x: number; y: number; w: number }[] = []
    if (!this.view) return
    const size = this.sizes, width = this.root.clientWidth
    const spots = list.map((t, i) => ({ t, w: size[i], ...this.view.tag(t.dataset.tag as RoomId, t.classList.contains('ours')) })).sort((a, b) => a.x - b.x)
    // Rooms go above and below the ship in turn, so no two labels sit on each other.
    spots.forEach((s, i) => {
      s.x = Math.max(s.w / 2 + 8, Math.min(width - s.w / 2 - 8, s.x))
      s.y += i % 2 ? 74 : -74
      for (let n = 0; n < 5 && used.some((u) => Math.abs(u.x - s.x) < (u.w + s.w) / 2 + 6 && Math.abs(u.y - s.y) < 48); n++) s.y += i % 2 ? 50 : -50
      s.y = Math.max(s.x - s.w / 2 < 240 ? 148 : 128, s.y)
      used.push(s)
      s.t.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%)`
    })
  }
}
