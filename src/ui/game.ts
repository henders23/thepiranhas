import { store } from '../store.ts'
import { music, play, setSound, sound, wake } from '../audio.ts'
import { glyph, Globe, colorOf } from '../map/globe.ts'
import * as C from '../rules/campaign.ts'
import { faceOf, person, trades, traits } from '../rules/people.ts'
import { deploy, extras, quota, twists, type Outcome } from '../rules/tactics.ts'
import { beats, scenes } from '../rules/story.ts'
import { facilities, governors, places } from '../rules/world.ts'
import { ShipView } from '../view/ship.ts'
import { el } from './dom.ts'
import { FightScreen } from './fight.ts'
import { MissionScreen } from './mission.ts'
import { hunters, type Fight, type Hunter } from '../rules/fight.ts'

const slot = 'piranhas.war'
type Tab = 'planet' | 'ship' | 'crew' | 'lab'
const face = (name: string) => `<img class="face" src="${faceOf(name)}" alt="" loading="lazy">`
const threatName = ['', 'Light', 'Some', 'Heavy', 'Severe', 'Everything they have']
const titleOf = (o: C.Op) => beats.find((b) => b.id === o.story)?.name ?? quota[o.kind].title
const pips = (n: number, of: number, cls = '') => `<span class="pips ${cls}" role="img" aria-label="${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < Math.round(n) ? 'on' : ''}"></i>`).join('')}</span>`
const bar = (n: number, cls = '') => `<span class="meter ${cls}" role="img" aria-label="${Math.round(n)} of 100"><i style="width:${n}%"></i></span>`

export class Game {
  c?: C.Campaign
  private tab: Tab = 'planet'
  private region = 'cairns'
  private op?: C.Op
  private squad: string[] = []
  private sheet = el('dialog', 'sheet')
  private stage = el('div', 'stage')
  private hud = el('div', 'hud')
  private shipBox = el('canvas', 'ship-canvas')
  private globeBox = el('div', 'globe')
  private tags = el('div', 'tags')
  private ship?: ShipView
  private globe?: Globe
  private mission?: MissionScreen
  private fight?: FightScreen
  constructor(private root: HTMLElement) {
    this.stage.append(this.shipBox, this.globeBox, this.tags)
    root.append(this.stage, this.hud, this.sheet)
    addEventListener('pointerdown', () => wake(), { capture: true })
    addEventListener('keydown', () => wake(), { capture: true })
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-go]') as HTMLButtonElement | null
      if (b && !this.root.querySelector('.mission')?.contains(b)) this.go(b.dataset.go!, b.dataset.id ?? '', b)
    })
    this.sheet.addEventListener('cancel', (e) => {
      if (this.sheet.dataset.stay) e.preventDefault()
      else this.op = undefined
    })
    addEventListener('resize', () => this.globe?.resize())
  }
  private get war() {
    return this.c!
  }
  private keep() {
    if (this.c) store.set(slot, C.save(this.c))
  }
  private back(which: 'ship' | 'globe') {
    this.root.dataset.back = which
    if (which === 'ship') {
      this.ship ??= new ShipView(this.shipBox)
      this.ship.onFrame = () => this.place()
      this.ship.run()
    } else {
      this.ship?.pause()
      if (!this.globe) {
        this.globe = new Globe(this.globeBox)
        this.globe.onPick = (id) => this.look(id)
        this.globe.onJob = (op) => this.brief(op)
      }
      this.globe.resize()
    }
  }

  // ---- Title ----
  title() {
    this.c = undefined
    this.root.dataset.screen = 'title'
    this.back('ship')
    this.ship!.look('title')
    this.tags.innerHTML = ''
    music('title')
    const old = C.load(store.get(slot))
    this.hud.innerHTML = `<main class="title"><h1>The<br>Piranhas</h1><p>The Concord runs the planet. You have five people, a stolen ship and a hole in the hull.</p>
      <nav>${old && !old.ending ? `<button class="main" data-go="continue">Continue <small>Week ${old.week}</small></button>` : ''}<button class="${old && !old.ending ? '' : 'main'}" data-go="new">New war</button><button data-go="trial">Try a ship fight</button><button data-go="help">How it works</button></nav></main>`
  }
  // One ship fight, and nothing in it touches the war you've got going.
  private trials() {
    const tips: Record<Hunter, string> = { picket: 'You’re the one doing the chasing. It’s over quickly.', hunter: 'One ship that’s faster than you are. Start here.', cutter: 'Marines, and a hunter beside them. Harder.', cruiser: 'You can’t win this one. Get away from it.' }
    this.open(`<h2>Try a ship fight</h2><p>It won’t touch your war.</p><div class="choices">${(['hunter', 'picket', 'cutter', 'cruiser'] as Hunter[]).map((k) => `<button data-go="try" data-id="${k}"><b>${hunters[k].name}</b><span>${tips[k]}</span></button>`).join('')}</div>`)
  }
  private trial(kind: Hunter) {
    this.close()
    this.fight?.close()
    this.ship?.pause()
    this.tags.innerHTML = this.hud.innerHTML = ''
    this.root.dataset.screen = 'fight'
    this.fight = new FightScreen(C.practice(kind, (Math.random() * 2 ** 31) | 0), (f) => this.trialOver(f.kind, f), () => this.open(`<h2>${kind === 'picket' ? 'Let it go?' : 'Run for it?'}</h2><p>In a war, ${kind === 'picket' ? 'it’d tell everybody where you are' : 'that costs hull and supplies'}. Here it only ends the fight.</p><footer><button class="main" data-go="try-over" data-id="${kind}">${kind === 'picket' ? 'Let it go' : 'Run'}</button><button data-go="shut">Keep at it</button></footer>`), () => this.help())
    this.root.append(this.fight.root)
  }
  private trialOver(kind: Hunter, f?: Fight) {
    this.fight?.close()
    this.fight = undefined
    this.title()
    const [title, text] = !f ? ['You called it off', kind === 'picket' ? 'It’s telling everybody now.' : 'You got out, and left some of the ship behind.'] : {
      away: ['You lost them', 'They’re still out there, looking at the wrong piece of wreckage.'],
      crippled: ['You took it apart', 'It’s one more bit of rubbish in the ring.'],
      boarded: ['They’re aboard', 'In a war, you’d be fighting them in your own corridors now.'],
      reported: ['They told everybody', 'In a war, something bigger would be on its way.'],
    }[f.over!]
    this.open(`<h2>${title}</h2><p>${text}</p>${f ? `<dl class="facts"><dt>Rounds</dt><dd>${f.round - 1}</dd><dt>Hull left</dt><dd>${f.hull}</dd><dt>Hits taken</dt><dd>${f.tally.hits}</dd><dt>Joint attacks</dt><dd>${f.tally.swarm}</dd></dl>` : ''}<footer><button class="main" data-go="try" data-id="${kind}">Go again</button><button data-go="trial">Try another ship</button><button data-go="shut">Back to the title</button></footer>`)
  }
  private newWar() {
    this.open(`<h2>New war</h2><p>You can lose this. When you do, start again and be louder somewhere else.</p>
      <div class="choices"><button data-go="begin" data-id="1"><b>Rag-tag</b><span>Smaller garrisons, and the Lattice grows more slowly. Start here.</span></button><button data-go="begin" data-id="0"><b>Hunted</b><span>The Concord at full strength.</span></button></div>
      ${C.load(store.get(slot)) ? '<p class="less">This replaces the war you’ve got going.</p>' : ''}`)
  }

  // ---- The command deck ----
  private show(tab: Tab = this.tab) {
    const c = this.war
    this.tab = tab
    this.root.dataset.screen = 'command'
    this.root.dataset.tab = tab
    music(tab === 'planet' ? 'map' : 'bridge')
    this.back(tab === 'planet' ? 'globe' : 'ship')
    if (tab === 'planet') this.globe!.show(c), this.globe!.choose(this.region, false)
    else this.ship!.look('ship')
    this.hud.innerHTML = this.top() + (tab === 'planet' ? this.planet() : tab === 'ship' ? this.rooms() : tab === 'crew' ? this.crew() : this.lab()) + this.foot()
    this.tags.innerHTML = tab === 'ship' ? (Object.keys(C.rooms) as C.RoomId[]).map((id) => `<button class="tag${c.rooms[id].level && c.rooms[id].on && !c.rooms[id].hurt && !c.rooms[id].dark ? '' : ' dim'}" data-room="${id}" data-go="room" data-id="${id}">${C.rooms[id].name}</button>`).join('') : ''
    this.keep()
    if (c.opening) return this.strike()
    if (c.ending) return this.end()
    if (c.boarded) return this.aboard()
    if (c.patrol) return this.found()
    if (c.story.queue.length) return this.scene()
    if (c.dilemma) this.dilemma()
  }
  private place() {
    for (const tag of this.tags.children as HTMLCollectionOf<HTMLElement>) {
      const at = this.ship!.tag(tag.dataset.room as C.RoomId)
      tag.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-50%)`
    }
  }
  private top() {
    const c = this.war, left = Math.ceil((100 - c.lattice) / C.latticeRate(c))
    return `<header class="top"><button class="logo" data-go="menu" aria-label="Menu">Piranhas</button><div class="week">Week <b>${c.week}</b></div>
      <div class="stat" title="Food, fuel and favours. ${C.upkeep} a week for each of the crew"><span>Supplies</span><b>${c.supplies}</b></div><div class="stat" title="What you know. Contacting a new cell costs ${C.contactCost}"><span>Intel</span><b>${c.intel}</b></div>
      <div class="stat" title="At nothing, that’s the end"><span>Hull</span><b class="${c.hull < 4 ? 'bad' : ''}">${c.hull}<small>/${C.maxHull(c)}</small></b></div>
      <div class="stat wide" title="How visible the ship is. From 40 a patrol might find you. At 100 they will. Fades ${C.fading(c)} a week"><span>Signature <em>${Math.round(c.signature)}</em></span>${bar(c.signature, c.signature > 70 ? 'hot' : 'warm')}</div>
      <div class="stat wide" title="Their surveillance network. When it covers the planet, there’s nowhere left to hide. ${C.factories(c)} works are building it"><span>Lattice <em>${Math.round(c.lattice)}</em></span>${bar(c.lattice, 'cold')}<small>${C.truth(c) && c.lattice >= 1 ? `About ${(Math.round(c.lattice * 4) * 100).toLocaleString('en-GB')} people. ` : ''}${left} weeks left</small></div></header>`
  }
  private foot() {
    const c = this.war, tabs: [Tab, string][] = [['planet', 'Planet'], ['ship', 'Ship'], ['crew', 'Crew'], ['lab', 'Lab']]
    return `<nav class="tabs">${tabs.map(([id, name]) => `<button data-go="tab" data-id="${id}" ${id === this.tab ? 'aria-current="page"' : ''}>${name}${id === 'lab' && !c.studying && C.studiable(c).length ? '<i></i>' : ''}</button>`).join('')}</nav>
      <div class="week-end"><button class="main" data-go="week">End week</button><span>${C.jobsAWeek - c.jobs ? `${C.jobsAWeek - c.jobs} job${C.jobsAWeek - c.jobs > 1 ? 's' : ''} left this week` : 'No jobs left this week'}</span></div>`
  }
  private job(o: C.Op) {
    return `<button class="job ${o.kind === 'defence' || o.kind === 'core' ? 'hot' : o.story ? 'tale' : ''}" data-go="job" data-id="${o.id}">${glyph(o.kind)}<span><b>${titleOf(o)}</b><small>${places[o.region].name}${o.captives?.length ? ` · ${o.captives.join(' and ')} inside` : ''}</small></span><em>${threatName[o.threat]}${o.weeks < 2 ? '<br>Last week' : ''}</em></button>`
  }
  private planet() {
    const c = this.war, core = c.ops.find((o) => o.kind === 'core'), fronts = c.regions.filter(C.ready).length
    return `<aside class="panel jobs"><h2>Jobs</h2>${c.ops.length ? c.ops.map((o) => this.job(o)).join('') : '<p>Nothing this week.</p>'}
      <section class="rising"><h3>The rising</h3><p>${core ? 'It’s started. Take the core before the week’s out.' : `When ${C.risingNeeds} regions are ready, you can give the word. A region’s ready with a cell at 5 strength and unrest at 60.`}</p>${core ? '' : `${pips(fronts, C.risingNeeds, 'big')}<button data-go="rise" ${C.canRise(c) ? 'class="main"' : 'disabled'}>Give the word</button>`}</section></aside>${this.regionPanel()}`
  }
  private regionPanel() {
    const c = this.war, r = C.region(c, this.region), p = places[this.region], g = governors.find((v) => v.id === r.governor), cell = r.cell
    const grip = `<div class="row"><span>Concord grip</span>${`<span class="meter"><i style="width:${r.grip}%;background:${colorOf(r)}"></i></span>`}<b>${Math.round(r.grip)}</b></div>`
    return `<aside class="panel region"><h2>${p.name}</h2>${C.free(r) ? '<p class="good">Free.</p>' : ''}
      ${grip}<div class="row"><span>Unrest</span>${bar(r.unrest, 'warm')}<b>${Math.round(r.unrest)}</b></div><div class="row"><span>Garrison</span>${pips(r.garrison, 5)}<b>${r.garrison}</b></div>
      ${r.has.length ? `<ul class="has">${r.has.map((f) => `<li><b>${facilities[f][0]}</b> ${facilities[f][1]}</li>`).join('')}</ul>` : ''}
      ${g ? `<div class="governor"><img src="faces/face-${g.face}.webp" alt=""><div><b>Governor ${g.name}</b><p>${g.way}. ${g.does}.</p></div></div>` : ''}
      ${cell ? this.cell(r) : `<section class="cell"><h3>No cell here</h3><p>Find a few people who’ll listen, and give them something to do.</p><button data-go="found" ${c.founded || c.intel < C.contactCost ? 'disabled' : ''}>Make contact <small>${C.contactCost} intel</small></button>${c.founded ? '<p class="less">One new cell a week.</p>' : ''}</section>`}</aside>`
  }
  private cell(r: C.Region) {
    const c = this.war, cell = r.cell!, sent = c.crew.find((m) => m.busy === r.id)
    return `<section class="cell"><h3>The cell${cell.leader ? `, led by ${cell.leader}` : ''}</h3>
      <div class="row"><span>Strength</span>${pips(cell.strength, 10, 'teal')}</div><div class="row"><span>Secrecy</span>${pips(cell.secrecy, 10, 'teal')}</div><div class="row"><span>Loyalty</span>${pips(cell.loyalty, 10, 'teal')}</div>
      <div class="stances">${(Object.keys(C.stances) as C.Stance[]).map((s) => `<button data-go="stance" data-id="${s}" class="${cell.stance === s ? 'on' : ''}" ${s === 'rise' && cell.strength < 3 ? 'disabled' : ''}><b>${C.stances[s][0]}</b><small>${C.stances[s][1]}</small></button>`).join('')}</div>
      ${sent ? `<p>${sent.name} is down there this week, training them. <button class="link" data-go="recall" data-id="${sent.name}">Call them back</button></p>` : `<button data-go="send">Send somebody to train them</button>`}
      ${cell.leader ? '' : '<button data-go="leader">Give them a leader</button>'}</section>`
  }
  private rooms() {
    const c = this.war
    return `<aside class="panel ship"><h2>The Redbelly</h2><p>Hiding in the debris ring. Nobody looks at rubbish.</p><div class="row"><span>Power</span>${pips(C.powerUsed(c), C.powerOf(c), 'big')}<b>${C.powerUsed(c)}/${C.powerOf(c)}</b></div>
      ${c.hull < C.maxHull(c) ? `<button data-go="hull" ${c.supplies < C.patchCost ? 'disabled' : ''}>Patch the hull <small>${C.patchCost} supplies</small></button>` : ''}
      <div class="rooms">${(Object.keys(C.rooms) as C.RoomId[]).map((id) => {
        const r = c.rooms[id], d = C.rooms[id], next = d.levels[r.level]
        return `<article class="room${(r.on && !r.hurt && !r.dark) || !r.level ? '' : ' off'}" id="room-${id}"><header><h3>${d.name}</h3>${pips(r.level, 3)}${id !== 'reactor' && r.level ? `<button class="link" data-go="power" data-id="${id}">${r.on ? 'Switch off' : 'Switch on'}</button>` : ''}</header><p>${r.level ? d.levels[r.level - 1] : 'Not built. ' + d.does}</p>${r.hurt ? '<p class="bad">Shot up. It does nothing until it’s mended.</p>' : r.dark && r.level ? '<p class="less">Shut until the end of the week.</p>' : ''}
          ${r.hurt ? `<button data-go="mend" data-id="${id}" ${c.supplies < C.mendCost ? 'disabled' : ''}>Mend it <small>${C.mendCost} supplies</small></button>` : next ? `<button data-go="upgrade" data-id="${id}" ${c.supplies < C.roomCost[r.level] ? 'disabled' : ''}>${r.level ? 'Upgrade' : 'Build'}: ${next} <small>${C.roomCost[r.level]} supplies${id === 'reactor' ? '' : ', +1 power'}</small></button>` : ''}</article>`
      }).join('')}</div></aside>`
  }
  private member(m: C.Member, extra = '') {
    const c = this.war, p = person(m.name), hp = C.healthOf(c, m), friends = Object.entries(m.bonds).filter(([n, v]) => v >= 3 && c.crew.some((x) => x.name === n)).map(([n]) => n)
    const state = m.busy === 'leave' ? 'On leave' : m.busy ? `In ${places[m.busy]?.name}` : m.hurt >= hp * 0.5 ? 'Laid up' : m.hurt ? 'Hurt' : m.shaken ? 'Shaken' : 'Fit'
    return `${face(m.name)}<div class="who"><h3>${m.name} <small>${C.ranks[m.rank]} ${trades[p.trade].name}</small></h3><p>${p.was}. “${p.says}”</p>
      <p class="facts"><b class="${state === 'Fit' ? 'good' : 'less'}">${state}</b> ${hp - m.hurt}/${hp} health · ${traits[m.trait][0]} (${traits[m.trait][1].charAt(0).toLowerCase() + traits[m.trait][1].slice(1)})${m.kills ? ` · ${m.kills} kill${m.kills > 1 ? 's' : ''}` : ''}${m.scars ? ` · ${m.scars} scar${m.scars > 1 ? 's' : ''}` : ''}${friends.length ? ` · Close to ${friends.slice(0, 2).join(' and ')}` : ''}</p>${extra}</div>`
  }
  private crew() {
    const c = this.war
    return `<aside class="panel crew"><h2>Crew</h2><div class="people">${c.crew.map((m) => `<article>${this.member(m, m.rank < 4 ? `<span class="xp" title="${m.xp} of ${C.steps[m.rank]} experience"><i style="width:${(m.xp / C.steps[m.rank]) * 100}%"></i></span>` : '')}</article>`).join('')}</div>
      <h2>Want to join</h2><div class="people">${c.pool.map((m) => {
        const cost = trades[person(m.name).trade].cost
        return `<article>${this.member(m, `<p>${trades[person(m.name).trade].does}.</p><button data-go="hire" data-id="${m.name}" ${c.supplies < cost || c.crew.length > 11 ? 'disabled' : ''}>Take them on <small>${cost} supplies, ${C.upkeep} a week</small></button>`)}</article>`
      }).join('') || '<p>Nobody this week.</p>'}</div>
      ${c.taken.length ? `<h2>In a cell</h2><div class="people">${c.taken.map((t) => `<article>${face(t.member.name)}<div class="who"><h3>${t.member.name}</h3><p>Taken in ${places[t.region].name}. A prison break might get them back.</p></div></article>`).join('')}</div>` : ''}
      ${c.dead.length ? `<h2>Gone</h2><ul class="dead">${c.dead.map((d) => `<li><b>${d.name}</b> ${d.how}</li>`).join('')}</ul>` : ''}</aside>`
  }
  private lab() {
    const c = this.war, rate = C.labRate(c)
    const tech = (t: C.Tech) => {
      const got = c.known.includes(t.id), now = c.studying === t.id, locked = !!t.deep && !c.opened.includes(t.branch), shut = !got && ((!!t.needs && !c.known.includes(t.needs)) || locked)
      const need = t.needs && !c.known.includes(t.needs) ? `Needs ${C.techs.find((v) => v.id === t.needs)!.name.toLowerCase()}` : 'Locked'
      return `<button data-go="study" data-id="${t.id}" class="${got ? 'got' : now ? 'on' : ''}" ${got || shut ? 'disabled' : ''}><b>${t.name}</b><span>${t.does}</span><small>${got ? 'Done' : shut ? need : now ? `${c.progress} of ${t.cost}` : rate ? `${Math.max(1, Math.ceil(t.cost / rate))} weeks` : `${t.cost} to do`}</small>${now ? bar((c.progress / t.cost) * 100, 'teal') : ''}</button>`
    }
    return `<aside class="panel lab"><h2>Lab</h2><p>${rate ? `Learning ${rate} a week. You won’t have time for all of it.` : 'The lab’s switched off.'}</p>${(Object.keys(C.branches) as C.Branch[]).map((id) => {
      const b = C.branches[id], open = c.opened.includes(id), all = C.techs.filter((t) => t.branch === id)
      return `<section class="branch"><header><h3>${b.name} <small>${b.from}</small></h3></header><div class="techs">${all.filter((t) => !t.deep).map(tech).join('')}</div>
        ${b.key ? `<p class="gate ${open ? 'open' : ''}">${open ? `${b.got}.` : `<b>To go further:</b> ${b.key}.`}</p>` : ''}${all.some((t) => t.deep) ? `<div class="techs deep">${all.filter((t) => t.deep).map(tech).join('')}</div>` : ''}</section>`
    }).join('')}</aside>`
  }

  // ---- Boxes ----
  private open(html: string, cls = '', stay = false) {
    this.sheet.className = 'sheet ' + cls
    stay ? (this.sheet.dataset.stay = '1') : delete this.sheet.dataset.stay
    this.sheet.innerHTML = `${stay ? '' : '<button class="shut" data-go="close" aria-label="Close">×</button>'}${html}`
    if (!this.sheet.open) this.sheet.showModal()
    this.sheet.scrollTop = 0
  }
  private close() {
    this.sheet.close()
    this.op = undefined
  }
  private look(id: string) {
    this.region = id
    this.globe?.choose(id)
    this.show('planet')
  }
  private brief(op: C.Op) {
    const c = this.war
    if (this.op !== op) {
      this.squad = c.crew.filter((m) => C.fit(c, m)).sort((a, b) => b.rank - a.rank || a.hurt - b.hurt).slice(0, C.squadSize(c)).map((m) => m.name)
      this.globe?.choose(op.region)
      this.region = op.region
    }
    this.op = op
    const size = C.squadSize(c), a = C.adaptedOf(c), learnt = [a.range && 'more shields', a.quiet && 'more eyes', a.blast > 1 && 'padded armour'].filter(Boolean)
    const g = governors.find((v) => v.id === op.governor), spent = c.jobs >= C.jobsAWeek && op.kind !== 'boarding' && op.kind !== 'core' && op.kind !== 'defence'
    const gain = [op.supplies && `${op.supplies} supplies`, op.intel && `${op.intel} intel`, { sabotage: 'Lattice −5', heist: '', prison: 'New recruits', assassination: 'No more governor', convoy: c.opened.includes('concord') ? 'A weaker garrison' : 'A weaker garrison, and an officer’s case for the lab', hijack: 'Unrest +20', defence: 'The cell lives', boarding: 'The ship', core: 'The war', strike: '' }[op.kind]].filter(Boolean).join(' · ')
    const extra = C.extraOf(c, op), roads = C.waysIn(c, op), way = roads.find((w) => w.id === op.way && !w.no) ?? roads[0], odd = op.twist && twists[op.twist]
    const known = op.scouted ? (odd ? `<b>${odd[0]}.</b> ${odd[1]}.` : 'Nothing odd about it.') : 'Nobody’s had a proper look.'
    const more = `${C.canScout(op) || op.scouted ? `<section class="scout"><h3>What we know</h3><p>${known}</p>${op.scouted ? '' : `<button data-go="scout" ${c.intel < C.scoutCost ? 'disabled' : ''}>Scout it <small>${C.scoutCost} intel. Shows what’s odd, and another way in</small></button>`}</section>` : ''}
      ${extra ? `<section class="extra"><h3>${extras[extra].title} <small>If you can</small></h3><p>${extras[extra].brief}</p><p class="good">${extras[extra].gain}.</p></section>` : ''}
      ${op.kind === 'hijack' ? `<section><h3>What to say</h3><div class="roads">${(Object.keys(C.messages) as C.Message[]).filter((m) => m !== 'truth' || C.truth(c)).map((m) => `<button data-go="message" data-id="${m}" aria-pressed="${(op.message ?? 'anger') === m}" class="${(op.message ?? 'anger') === m ? 'on' : ''}"><b>${C.messages[m][0]}</b><span>${C.messages[m][1]}</span></button>`).join('')}</div></section>` : ''}
      ${roads.length ? `<section><h3>Way in</h3><div class="roads">${roads.map((w) => `<button data-go="way" data-id="${w.id}" aria-pressed="${w === way}" class="${w === way ? 'on' : ''}" ${w.no ? 'disabled' : ''}><b>${w.name}</b><span>${w.no ?? w.does}</span></button>`).join('')}</div></section>` : ''}`
    this.open(`<h2>${titleOf(op)}</h2><p class="where">${op.kind === 'boarding' ? 'Aboard the Redbelly' : places[op.region].name}</p><p>${quota[op.kind].brief}${op.clamps ? ` ${op.clamps > 2 ? 'Three clamps held, so they’re coming in everywhere.' : op.clamps > 1 ? 'Two clamps held, so there are two ways in.' : 'Only one clamp held, so there’s one way in.'} Anybody who was at a station starts there.` : ''}</p>
      <dl class="facts"><dt>Guard</dt><dd>${pips(op.threat, 5)} ${threatName[op.threat]}</dd><dt>If it works</dt><dd>${gain}</dd>${g ? `<dt>Target</dt><dd>${g.name}</dd>` : ''}${op.captives?.length ? `<dt>Inside</dt><dd>${op.captives.join(', ')}</dd>` : ''}${learnt.length ? `<dt>They’ve learnt</dt><dd>${learnt.join(', ')}</dd>` : ''}</dl>${more}
      <h3>Who’s going <small>${this.squad.length} of ${size}</small></h3><div class="pick">${c.crew.map((m) => {
        const ok = C.fit(c, m), hp = C.healthOf(c, m)
        return `<button data-go="pick" data-id="${m.name}" class="${this.squad.includes(m.name) ? 'on' : ''}" aria-pressed="${this.squad.includes(m.name)}" ${ok ? '' : 'disabled'}>${face(m.name)}<b>${m.name}</b><small>${trades[person(m.name).trade].name}</small><small>${ok ? `${hp - m.hurt}/${hp} health` : m.busy ? 'Away' : 'Laid up'}</small></button>`
      }).join('')}</div>
      <footer><button class="main" data-go="launch" ${this.squad.length && !spent ? '' : 'disabled'}>${op.kind === 'boarding' ? 'Fight' : 'Go'}</button>${spent ? '<span class="less">You’ve done two jobs this week. The crew’s worn out.</span>' : op.weeks < 2 && op.kind === 'defence' ? '<span class="less">Leave it, and the cell’s gone by the weekend.</span>' : ''}</footer>`, 'brief wide', op.kind === 'boarding')
  }
  // Redraw the briefing without losing your place in it.
  private again() {
    const y = this.sheet.scrollTop
    this.brief(this.op!)
    this.sheet.scrollTop = y
  }
  private lines(id: string, where = '') {
    return `<div class="lines">${scenes[id].lines(this.war, where).map((l) => (l.who ? `<div class="said"><img src="${l.face}" alt=""><p><b>${l.who}</b>${l.says}</p></div>` : `<p>${l.says}</p>`)).join('')}</div>`
  }
  private scene() {
    const { id, region } = this.war.story.queue[0], s = scenes[id]
    this.open(`<h2>${s.title}</h2>${s.where ? `<p class="where">${s.where}</p>` : ''}${this.lines(id, places[region].name)}<footer><button class="main" data-go="scene">Carry on</button></footer>`, 'scene', true)
  }
  private strike() {
    this.open(`<h2>${scenes.open.title}</h2><p class="where">${scenes.open.where}</p>${this.lines('open')}<footer><button class="main" data-go="strike">Get to the ship</button><button data-go="skip">Skip the fight</button></footer>`, 'scene', true)
  }
  // Anything still waiting to be said?
  private pending() {
    const c = this.c
    return !!c && this.root.dataset.screen === 'command' && !c.ending && (c.opening || c.patrol || c.boarded || c.story.queue.length > 0 || !!c.dilemma)
  }
  private launch() {
    const c = this.war, op = this.op!, names = [...this.squad]
    this.sheet.close()
    this.keep()
    this.ship?.pause()
    this.root.dataset.screen = 'mission'
    const t = deploy(C.missionOf(c, op), C.squadFor(c, names), C.modsOf(c))
    this.mission = new MissionScreen(t, (o) => this.debrief(op, o), () => this.help())
    this.root.append(this.mission.root)
    this.mission.begin()
  }
  private debrief(op: C.Op, o: Outcome) {
    const c = this.war, notes = C.settleJob(c, op, o)
    this.mission?.root.remove()
    this.mission = undefined
    this.op = undefined
    this.show(op.kind === 'boarding' ? 'ship' : 'planet')
    if (c.ending) return
    this.region = op.kind === 'strike' ? 'cairns' : this.region
    const won = o.done && o.fighters.some((f) => f.fate === 'home')
    this.open(`<h2>${won ? 'It worked' : 'It didn’t work'}</h2><p class="where">${titleOf(op)}, ${op.kind === 'boarding' ? 'aboard the Redbelly' : places[op.region].name}</p>${this.notes(notes)}
      <div class="back">${o.fighters.map((f) => `<figure class="${f.fate}">${face(f.name)}<figcaption><b>${f.name}</b><small>${f.fate === 'home' ? `${f.hp}/${f.max} health` : f.fate === 'dead' ? 'Killed' : 'Taken'}${f.kills ? ` · ${f.kills} down` : ''}</small></figcaption></figure>`).join('')}</div>
      <p>${op.kind === 'strike' ? 'Nobody’s ever left dock seven without permission before.' : o.loud ? `The alarm ran for ${o.loud} turn${o.loud > 1 ? 's' : ''}, and they traced some of it back.` : 'Nobody ever knew you were there.'}${op.kind === 'strike' ? '' : ` Signature ${Math.round(c.signature)}.`}</p><footer><button class="main" data-go="close">Carry on</button></footer>`)
  }
  private notes = (list: C.Note[]) => `<ul class="notes">${list.map((n) => `<li class="${n.tone}">${n.text}.</li>`).join('')}</ul>`
  private week() {
    const c = this.war, was = { supplies: c.supplies, intel: c.intel, lattice: c.lattice, signature: c.signature }
    C.endWeek(c)
    play('click', 0.4)
    this.show()
    if (c.ending || c.patrol || c.boarded || c.dilemma || c.story.queue.length) return void (this.held = c.notes)
    this.report(c.notes, was)
  }
  private held?: C.Note[]
  private report(notes: C.Note[], was?: { supplies: number; intel: number; lattice: number; signature: number }) {
    const c = this.war, by = (n: number) => (n >= 0 ? '+' : '−') + Math.abs(Math.round(n))
    this.open(`<h2>Week ${c.week}</h2>${notes.length ? this.notes(notes) : '<p>A quiet week. Nobody trusts it.</p>'}${was ? `<dl class="facts"><dt>Supplies</dt><dd>${by(c.supplies - was.supplies)}</dd><dt>Intel</dt><dd>${by(c.intel - was.intel)}</dd><dt>Signature</dt><dd>${by(c.signature - was.signature)}</dd><dt>Lattice</dt><dd>${by(c.lattice - was.lattice)}</dd></dl>` : ''}<footer><button class="main" data-go="close">Carry on</button></footer>`)
  }
  private dilemma() {
    const c = this.war, d = c.dilemma!, q = C.dilemmas[d.id]
    this.open(`<h2>${q.title}</h2><p>${q.text(places[d.region].name, d.who)}</p><div class="choices">${q.choices.map(([a, b], i) => `<button data-go="choose" data-id="${i}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>`, 'dilemma', true)
  }
  private found() {
    const c = this.war, { kind, warned } = c.patrol!, k = hunters[kind], odds = Math.round(C.hideOdds(c)), able = c.crew.some((m) => C.fit(c, m)), cost = C.running(c)
    const why = { picket: 'A small ship has come round the edge of the ring, and it’s stopped.', hunter: 'Something fast is working its way through the wreckage. It’s checking every piece.', cutter: 'They know exactly where we are. The cutter’s full of marines, and there’s a hunter beside it.', cruiser: 'Garrick Stroud has come in person. The cruiser’s so big that it’s blocking out the sun.' }[kind]
    this.open(`<h2>${kind === 'cruiser' ? 'Stroud' : 'They’ve found us'}</h2><p class="where">${k.name}${warned ? ', as we heard' : ''}</p><p>${why}</p><p>${k.brief}</p><div class="choices"><button data-go="fight" ${able ? '' : 'disabled'}><b>${kind === 'picket' ? 'Go after it' : 'All hands'}</b><span>${able ? 'A ship fight. About five minutes.' : 'Nobody’s fit to fly.'}</span></button>${kind === 'cutter' ? '' : `<button data-go="hide"><b>Shut everything off and hope</b><span>${odds}% they go past. Every room but the stealth core stays shut this week. If they don’t, you’re in a fight${kind === 'picket' ? '' : ', and they start close'}.</span></button>`}${kind === 'picket' ? '<button data-go="letgo"><b>Let it go</b><span>It tells everybody. Signature +25.</span></button>' : `<button data-go="flee"><b>Run</b><span>−${cost.hull} hull and ${c.known.includes('cold') ? 'a tenth' : 'a third'} of the supplies. Signature drops to ${cost.signature}.</span></button>`}</div>`, 'raid', true)
    play('alert', 0.5)
  }
  private aboard() {
    const c = this.war, n = c.boarded!.clamps
    if (c.crew.some((m) => C.fit(c, m))) return this.brief(C.boarders(c))
    this.open(`<h2>They’re aboard</h2><p>${n > 1 ? `${n} clamps are` : 'One clamp is'} through the hull, and there’s nobody fit to meet them.</p><footer><button class="main" data-go="overrun">Hide in the ducts <small>−5 hull, and half the supplies</small></button></footer>`, 'raid', true)
  }
  private battle(seen = false) {
    const c = this.war
    this.close()
    this.keep()
    this.ship?.pause()
    this.root.dataset.screen = 'fight'
    this.fight = new FightScreen(C.fightOf(c, seen), (f) => this.after(f), () => this.bolt(), () => this.help())
    this.root.append(this.fight.root)
  }
  private bolt() {
    const c = this.war, cost = C.running(c)
    this.open(c.patrol?.kind === 'picket' ? '<h2>Let it go?</h2><p>It’ll tell everybody. Signature +25.</p><footer><button class="main" data-go="letgo">Let it go</button><button data-go="shut">Keep at it</button></footer>' : `<h2>Run for it?</h2><p>Everything into the engines, and whatever’s loose goes out of the back. It costs ${cost.hull} hull and ${c.known.includes('cold') ? 'a tenth' : 'a third'} of the supplies, on top of what they’ve already done.</p><footer><button class="main" data-go="flee">Run</button><button data-go="shut">Stay and fight</button></footer>`)
  }
  private after(f: Fight) {
    const c = this.war, notes = C.settleFight(c, f)
    this.fight?.close()
    this.fight = undefined
    this.tab = 'ship'
    // The boarders won't wait for a report.
    if (!c.boarded) this.held ??= notes
    this.show()
    if (!this.sheet.open && this.held) this.report(this.held), (this.held = undefined)
  }
  private end() {
    const c = this.war, words = {
      free: ['The planet’s free', 'The Lattice went dark at four in the morning, and every window on the night side had a light in it. Somebody is still singing the song about you.'],
      ship: ['The Redbelly is lost', 'She burned up over the sea. People on the beach thought it was a shooting star, and made a wish.'],
      lattice: ['The Lattice is finished', 'It sees everything now. It saw you. There’s nowhere left on the planet, or above it, to hide.'],
      spent: ['There’s nobody left', 'The ship’s still up there, in the rubbish, with the lights on.'],
    }[c.ending!]
    music(c.ending === 'free' ? 'ending' : 'reckoning')
    const jobs = c.crew.reduce((n, m) => n + m.kills, 0)
    this.open(`<h2>${words[0]}</h2><p>${words[1]}</p><dl class="facts"><dt>Weeks</dt><dd>${c.week}</dd><dt>Free regions</dt><dd>${c.regions.filter(C.free).length} of 18</dd><dt>Dead</dt><dd>${c.dead.length ? c.dead.map((d) => d.name).join(', ') : 'Nobody'}</dd><dt>Still here</dt><dd>${c.crew.map((m) => m.name).join(', ') || 'Nobody'}${jobs ? `, with ${jobs} kills between them` : ''}</dd></dl><footer><button class="main" data-go="leave">Back to the title</button></footer>`, c.ending === 'free' ? 'won' : 'lost', true)
    store.remove(slot)
  }
  help() {
    this.open(`<h2>How it works</h2><div class="help"><section><h3>The war</h3><p>Every week you can do two jobs. Then the week ends, your cells do what you told them to, and the Concord does what it likes.</p><p><b>Signature</b> is how easy you are to find. Jobs raise it, and alarms raise it more. From 40 a patrol might find you, and at 100 they will.</p><p><b>The Lattice</b> is their surveillance network. Lose all your chances to blow up the works, and it covers the planet. That’s the end.</p><p><b>Cells</b> are how you win. Train them, keep them hidden, and when five regions are ready, give the word.</p></section>
      <section><h3>Ship fights</h3><p>You’re shown what they’re about to do, and what your orders will come to, before you press Go.</p><p>Share the <b>power</b> between four stations. Click a room on the ship to shut it for more, but it stays shut that week. A station with the right person does better. Be faster than them, and you pull a step further away.</p><p>Guns, a jam and a close pass at <b>the same part</b> of their ship do far more together than apart. Break the engines and they can’t keep up.</p><p>The first hit on a room puts it out. The rest go into the hull. If clamps hold, you have one round to cut them.</p></section>
      <section><h3>The fights</h3><p>Everybody gets two actions. Firing ends their turn, so move first.</p><p><b>Before you go,</b> scouting shows what’s odd about a job and finds another way in. A strong cell can open a better one. The extra goal is always worth something, and never worth everybody.</p><p>You start <b>hidden</b>. Red tiles are where a guard is looking. Knives are silent. Guns aren’t. Once the alarm’s up, more of them come every couple of turns, so do the job and leave.</p><p><b>Swarm.</b> Every different fighter who goes for the same target in a turn aims 10 better and does 1 more damage than the last.</p><p><b>Graze.</b> A near miss still does half.</p><p>Somebody who goes down is dying, not dead. A medic gets them up. Anybody else can stop the bleeding and carry them. Leave them, and they’re taken.</p></section>
      <section><h3>The planet</h3><dl><dt>Drag, WASD</dt><dd>Turn it</dd><dt>Wheel, + and −</dt><dd>Zoom</dd><dt>Click</dt><dd>Pick a region, or a job</dd><dt>H</dt><dd>See all of it</dd></dl><h3>In a fight</h3><dl><dt>Click</dt><dd>Move, pick somebody, or aim. Click again to fire</dd><dt>1 to 7, F, L</dt><dd>Orders</dd><dt>Tab</dt><dd>Next fighter</dd><dt>Enter</dt><dd>Fire, or end the turn</dd><dt>Drag, WASD</dt><dd>Move the view</dd><dt>Q and E</dt><dd>Turn it</dd><dt>Wheel</dt><dd>Zoom</dd></dl></section></div>`, 'wide')
  }
  private choosing(what: 'send' | 'leader') {
    const c = this.war, list = c.crew.filter((m) => !m.busy && (what === 'send' || m.rank >= 2))
    this.open(`<h2>${what === 'send' ? 'Who’s training them?' : 'Who’s leading them?'}</h2><p>${what === 'send' ? 'They’re away until the end of the week, and can’t go on jobs.' : 'They leave the ship for good. The cell gets +2 strength and total loyalty. Hunters and up only.'}</p><div class="pick">${list.map((m) => `<button data-go="${what}-who" data-id="${m.name}">${face(m.name)}<b>${m.name}</b><small>${C.ranks[m.rank]} ${trades[person(m.name).trade].name}</small></button>`).join('') || '<p>Nobody can.</p>'}</div>`)
  }

  // ---- Every button ----
  private go(what: string, id: string, b: HTMLButtonElement): void {
    const c = this.c!, tried = (no?: string | void) => {
      play(no ? 'ui-denied' : 'click', 0.35)
      if (no) this.toast(no)
      else this.show()
    }
    switch (what) {
      case 'continue': this.c = C.load(store.get(slot)); return this.c ? this.show('planet') : this.title()
      case 'new': return this.newWar()
      case 'begin': this.close(); this.c = C.begin((Math.random() * 2 ** 31) | 0, Number(id)); this.region = 'cairns'; return this.show('planet')
      case 'trial': return this.trials()
      case 'try': return this.trial(id as Hunter)
      case 'try-over': this.close(); return this.trialOver(id as Hunter)
      case 'help': return this.help()
      case 'close': {
        this.close()
        const notes = this.held
        this.held = undefined
        return notes ? this.report(notes) : this.pending() ? this.show() : undefined
      }
      case 'menu': return this.open(`<h2>The Piranhas</h2><div class="choices"><button data-go="help"><b>How it works</b></button><button data-go="sound"><b>Sound is ${sound.on ? 'on' : 'off'}</b></button><button data-go="leave"><b>Back to the title</b><span>The war’s saved.</span></button></div>`)
      case 'sound': setSound(!sound.on); return this.go('menu', '', b)
      case 'leave': this.close(); return this.title()
      case 'tab': play('click', 0.3); return this.show(id as Tab)
      case 'room': return document.getElementById('room-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      case 'job': return this.brief(c.ops.find((o) => o.id === Number(id))!)
      case 'pick': {
        const at = this.squad.indexOf(id)
        if (at >= 0) this.squad.splice(at, 1)
        else if (this.squad.length < C.squadSize(c)) this.squad.push(id)
        else return this.toast('The drop ship’s full')
        return this.again()
      }
      case 'way': this.op!.way = id as never; play('click', 0.3); return this.again()
      case 'message': this.op!.message = id as C.Message; play('click', 0.3); return this.again()
      case 'scout': {
        const no = C.scout(c, this.op!)
        if (no) return this.toast(no)
        play('confirm', 0.4)
        const op = this.op!, was = this.sheet.scrollTop
        this.keep()
        this.op = op
        this.again()
        this.sheet.scrollTop = was
        return
      }
      case 'strike': this.op = C.strike(c); this.squad = c.crew.map((m) => m.name); return this.launch()
      case 'skip': C.settleStrike(c); this.close(); return this.show('planet')
      case 'scene': {
        const { id: was } = c.story.queue.shift()!, notes = this.held
        this.close()
        this.show()
        if (was === 'landed') return this.help()
        if (this.sheet.open) return
        this.held = undefined
        return notes ? this.report(notes) : undefined
      }
      case 'launch': return this.launch()
      case 'week': return this.week()
      case 'found': return tried(C.found(c, this.region))
      case 'stance': return tried(C.order(c, this.region, id as C.Stance))
      case 'send': case 'leader': return this.choosing(what)
      case 'send-who': this.close(); return tried(C.train(c, this.region, id))
      case 'leader-who': this.close(); return tried(C.lead(c, this.region, id))
      case 'recall': C.recall(c, id); return tried()
      case 'upgrade': return tried(C.upgrade(c, id as C.RoomId))
      case 'power': return tried(C.toggle(c, id as C.RoomId))
      case 'hull': return tried(C.patchHull(c))
      case 'hire': return tried(C.hire(c, id))
      case 'study': return tried(C.study(c, id))
      case 'choose': {
        C.choose(c, Number(id) as 0 | 1)
        const notes = this.held
        this.held = undefined
        this.close()
        this.show()
        return notes ? this.report(notes) : undefined
      }
      case 'flee': {
        this.fight?.close()
        this.fight = undefined
        C.flee(c)
        this.close()
        this.show()
        return
      }
      case 'fight': return this.battle()
      case 'shut': return this.close()
      case 'overrun': C.overrun(c); this.close(); return this.show()
      case 'letgo': this.fight?.close(); this.fight = undefined; C.letGo(c); this.close(); return this.show()
      case 'hide': {
        const won = C.hide(c)
        this.close()
        if (!won) return this.battle(true)
        this.held ??= c.notes.slice(-1)
        this.show()
        if (!this.sheet.open) this.report(this.held), (this.held = undefined)
        return
      }
      case 'mend': return tried(C.mendRoom(c, id as C.RoomId))
      case 'rise': {
        const no = C.rise(c)
        tried(no)
        if (!no) this.brief(c.ops.find((o) => o.kind === 'core')!)
      }
    }
  }
  private toast(text: string) {
    const t = el('div', 'toast', text)
    t.setAttribute('role', 'status')
    ;(this.sheet.open ? this.sheet : this.root).append(t)
    setTimeout(() => t.remove(), 2400)
  }
}
