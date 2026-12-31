import './globe.css'
import { apart, Camera, clamp, degrees, flight, onBall, type Spot, type Vec, type View } from './camera.ts'
import { glyph } from './icons.ts'
import ostra from './ostra.json'
import { lands, Painter } from './paint.ts'
import { free, ready, type Campaign, type Op, type Region } from '../rules/campaign.ts'
import { beats } from '../rules/story.ts'
import { quota } from '../rules/tactics.ts'
import { places } from '../rules/world.ts'
import { el } from '../ui/dom.ts'

export { glyph }
type Chart = { order: string[]; regions: Record<string, { at: number[]; land: string[] }> }
const { order, regions: chart } = ostra as Chart
const seats = Object.fromEntries(order.map((id) => [id, degrees(chart[id].at)])) as Record<string, Spot>

// Teal for yours, ochre for up for grabs, red for theirs.
const scale: [number, Vec][] = [[0, [64, 208, 188]], [30, [150, 176, 120]], [55, [214, 158, 72]], [100, [214, 58, 42]]]
const shadeOf = (grip: number): Vec => {
  const i = clamp(scale.findIndex(([at]) => grip <= at), 1, scale.length - 1), [a, p] = scale[i - 1], [b, q] = scale[i], t = clamp((grip - a) / (b - a), 0, 1)
  return [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t) as Vec
}
export const colorOf = (r: Region) => `rgb(${shadeOf(r.grip).map(Math.round).join(' ')})`

type Mark = { id: string; box: HTMLElement; name: HTMLElement; html: string; at: Vec; wide: number; tall: number; rank: number }
const calm = matchMedia('(prefers-reduced-motion:reduce)')

const titleOf = (o: Op) => beats.find((b) => b.id === o.story)?.name ?? quota[o.kind].title

export class Globe {
  onPick?: (id: string) => void
  onJob?: (op: Op) => void
  private cam = new Camera()
  private canvas = el('canvas', 'planet-canvas')
  private links = el('canvas', 'planet-links')
  private labels = el('div', 'marks')
  private painter: Painter
  private marks: Mark[]
  private war?: Campaign
  private chosen = ''
  private over = ''
  private near = new Set<string>()
  // What the colours are on their way to.
  private tintTo = new Float32Array(lands * 3)
  private stateTo = new Float32Array(lands * 4)
  private who = new Uint8Array(0)
  private wide = 1024
  // Movement
  private size = 0 // where the zoom is heading, or 0
  private pull?: { x: number; y: number; at: Spot } // the spot the wheel's zooming on
  private drift: [number, number] = [0, 0]
  private trip?: ReturnType<typeof flight> & { from: number }
  private hand?: { id: number; x: number; y: number; downX: number; downY: number; at?: Spot; moved: boolean; trail: [number, number, number][] }
  private dragged = false
  private keys = new Set<string>()
  private home = 300
  private frame = 0
  private last = 0
  private sharp = 1
  private slow = 0
  private picking = false
  private fresh = true
  constructor(private box: HTMLElement) {
    const tools = el('div', 'planet-tools', `<div class="planet-zoom"><button data-turn="in" title="Zoom in (+)" aria-label="Zoom in">${tool('M12 5v14M5 12h14')}</button><button data-turn="out" title="Zoom out (−)" aria-label="Zoom out">${tool('M5 12h14')}</button><button data-turn="home" title="See the whole planet (H)" aria-label="See the whole planet">${tool('M12 4a8 8 0 1 0 .01 0M4 12h16M12 4c-5 5-5 11 0 16 5-5 5-11 0-16')}</button></div>
      <div class="planet-key"><i style="background:linear-gradient(90deg,${scale.map(([at, c]) => `rgb(${c.join(' ')}) ${at}%`).join()})"></i><span>Free</span><span>Concord</span></div>`)
    box.append(this.canvas, this.links, this.labels, tools)
    this.painter = new Painter(this.canvas, () => this.wake())
    this.marks = order.map((id) => {
      const mark = el('div', 'mark'), name = el('button', 'mark-name')
      mark.append(name)
      this.labels.append(mark)
      return { id, box: mark, name, html: '', at: onBall(seats[id]), wide: 0, tall: 0, rank: 0 }
    })
    this.labels.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (!b || this.dragged) return
      const op = b.dataset.op && this.war?.ops.find((o) => o.id === Number(b.dataset.op))
      if (op) this.onJob?.(op)
      else this.pick(b.dataset.region!)
    })
    this.labels.addEventListener('pointerover', (e) => this.hover((e.target as HTMLElement).closest('button')?.dataset.region ?? ''))
    this.labels.addEventListener('focusin', (e) => {
      const b = e.target as HTMLElement
      if (b.matches(':focus-visible') && b.dataset.region) this.goTo(b.dataset.region, 0.75)
    })
    tools.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest('button')?.dataset.turn
      if (what === 'home') this.whole()
      else if (what) this.zoom(what === 'in' ? 1.5 : 1 / 1.5)
    })
    this.listen()
    this.cam.view = { ...degrees([116, -4]), size: 300 }
    this.resize()
    this.load()
  }
  private async load() {
    const image = async (name: string) => createImageBitmap(await (await fetch(`planet/${name}.webp`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const [ground, lands] = await Promise.all([image('ground'), image('lands')])
    // A small copy of who's where, for the mouse.
    const small = el('canvas')
    small.width = this.wide
    small.height = this.wide / 2
    const pen = small.getContext('2d', { willReadFrequently: true })!
    pen.imageSmoothingEnabled = false
    pen.drawImage(lands, 0, 0, small.width, small.height)
    const px = pen.getImageData(0, 0, small.width, small.height).data
    this.who = Uint8Array.from({ length: px.length / 4 }, (_, i) => (px[i * 4 + 2] > 122 ? Math.floor(px[i * 4] / 12) : 255))
    this.painter.load(ground, lands)
    this.box.classList.add('ready')
    this.wake()
  }

  // ---- What the game asks for ----
  show(c: Campaign) {
    this.war = c
    c.regions.forEach((r) => {
      const i = order.indexOf(r.id), color = shadeOf(r.grip)
      for (let k = 0; k < 3; k++) this.tintTo[i * 3 + k] = color[k] / 255
      this.stateTo[i * 4 + 3] = ready(r) && !free(r) ? 1 : 0
      const m = this.marks[i], ops = c.ops.filter((o) => o.region === r.id && o.kind !== 'boarding'), hot = ops.some((o) => o.kind === 'defence' || o.kind === 'core')
      m.rank = hot ? 4 : ops.length ? 3 : r.cell ? 2 : 1
      const html = `<span class="jobs-here">${ops.map((o) => `<button class="mark-job${o.kind === 'defence' || o.kind === 'core' ? ' hot' : o.story ? ' tale' : ''}" data-op="${o.id}" data-region="${r.id}" title="${titleOf(o)}" aria-label="${titleOf(o)}, ${places[r.id].name}">${glyph(o.kind)}</button>`).join('')}</span>`
        + `<button class="mark-name" data-region="${r.id}"><b>${places[r.id].name}</b>${r.cell ? `<span class="mark-cell" title="Your cell: strength ${Math.round(r.cell.strength)} of 10"><i style="width:${r.cell.strength * 10}%"></i></span>` : ''}<span class="mark-has">${r.has.map(glyph).join('')}</span></button>`
      if (html === m.html) return
      m.html = html
      m.box.innerHTML = html
      m.name = m.box.querySelector('.mark-name')!
      m.wide = 0
    })
    this.mark()
    if (this.fresh) this.painter.tint.set(this.tintTo)
    this.wake()
  }
  choose(id: string, go = true) {
    const first = this.fresh
    this.fresh = false
    this.chosen = id
    this.near = new Set(places[id]?.near)
    this.mark()
    // Clicking somewhere already in plain view shouldn't throw the planet about.
    if (first) this.cam.view = { ...seats[id], size: this.home }
    else if (go) this.goTo(id, this.picking ? 0.62 : 0.2)
    this.wake()
  }
  resize() {
    const { cam } = this, w = this.box.clientWidth, h = this.box.clientHeight
    if (!w || !h) return
    const was = this.home, top = 66, foot = 88, sides = Math.min(400, w * 0.31)
    cam.width = w
    cam.height = h
    cam.mid = [w / 2, (h + top - foot) / 2]
    this.home = Math.max(170, Math.min((w - sides * 2) / 2, (h - top - foot) / 2) * 0.96)
    cam.least = this.home * 0.8
    cam.most = this.home * 2.7
    cam.zoomTo((cam.view.size / was) * this.home)
    const dots = Math.min(2, devicePixelRatio || 1)
    this.links.width = w * dots
    this.links.height = h * dots
    for (const m of this.marks) m.wide = 0
    this.wake()
  }

  // ---- Getting about ----
  private stop() {
    this.trip = undefined
    this.drift = [0, 0]
    this.size = 0
    this.pull = undefined
  }
  private flyTo(to: View) {
    this.stop()
    if (calm.matches) this.cam.view = { ...to }
    else this.trip = { ...flight(this.cam.view, to), from: performance.now() }
    this.wake()
  }
  private goTo(id: string, slack: number) {
    const { x, y, front } = this.cam.project(onBall(seats[id])), off = Math.hypot(x - this.cam.mid[0], y - this.cam.mid[1])
    if (front > 0.15 && off < slack * this.home) return
    this.flyTo({ ...seats[id], size: this.trip ? this.cam.view.size : this.size || this.cam.view.size })
  }
  private whole() {
    this.flyTo({ ...(seats[this.chosen] ?? this.cam.view), size: this.home })
  }
  private zoom(by: number, x = this.cam.mid[0], y = this.cam.mid[1]) {
    const { cam } = this, from = this.size || cam.view.size
    this.trip = undefined
    this.drift = [0, 0]
    if (!this.pull || Math.hypot(this.pull.x - x, this.pull.y - y) > 2) { const at = cam.spot(x, y); this.pull = at && { x, y, at } }
    this.size = clamp(from * by, cam.least, cam.most)
    if (calm.matches) this.settle(this.size)
    this.wake()
  }
  private settle(size: number) {
    this.cam.zoomTo(size)
    if (this.pull) this.cam.hold(this.pull.at, this.pull.x, this.pull.y)
  }
  private pick(id: string) {
    this.picking = true
    this.onPick?.(id)
    this.picking = false
  }
  private regionAt(x: number, y: number) {
    const at = this.cam.spot(x, y)
    if (!at || !this.who.length) return ''
    const w = this.wide, h = w / 2, col = Math.floor((at.lon / (2 * Math.PI) + 0.5) * w) % w, row = Math.min(h - 1, Math.floor((0.5 - at.lat / Math.PI) * h))
    // Islands are small, so a near miss counts.
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
      const id = order[this.who[clamp(row + dy, 0, h - 1) * w + ((col + dx + w) % w)]]
      if (id) return id
    }
    return ''
  }
  private hover(id: string) {
    if (id === this.over) return
    this.over = id
    this.canvas.classList.toggle('on-land', !!id)
    this.mark()
    this.wake()
  }
  private mark() {
    order.forEach((id, i) => {
      this.stateTo[i * 4] = id === this.over ? 1 : 0
      this.stateTo[i * 4 + 1] = id === this.chosen ? 1 : 0
      this.stateTo[i * 4 + 2] = this.near.has(id) ? 1 : 0
      this.marks[i].box.classList.toggle('chosen', id === this.chosen)
      this.marks[i].box.classList.toggle('over', id === this.over)
    })
  }
  private listen() {
    const { canvas, cam } = this, at = (e: MouseEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    // Names and job markers sit on top of the ground, so a drag can start on one of those too.
    this.box.addEventListener('pointerdown', (e) => {
      if (e.button > 1 || (e.target as HTMLElement).closest('.planet-tools')) return
      const [x, y] = at(e)
      this.stop()
      this.dragged = false
      this.hand = { id: e.pointerId, x, y, downX: x, downY: y, at: cam.spot(x, y), moved: false, trail: [[e.timeStamp, x, y]] }
    })
    this.box.addEventListener('pointermove', (e) => {
      const [x, y] = at(e), { hand } = this
      if (!hand || hand.id !== e.pointerId || !e.buttons) {
        this.hand = undefined
        return e.target === canvas ? this.hover(this.regionAt(x, y)) : undefined
      }
      if (!hand.moved && Math.hypot(x - hand.downX, y - hand.downY) < 5) return
      if (!hand.moved) canvas.setPointerCapture(e.pointerId)
      hand.moved = this.dragged = true
      canvas.classList.add('dragging')
      // The ground you grabbed stays under the pointer. Off the edge there's nothing to hold, so just turn.
      if (!hand.at || !cam.hold(hand.at, x, y)) {
        cam.slide(x - hand.x, y - hand.y)
        hand.at = cam.spot(x, y)
      }
      hand.x = x
      hand.y = y
      hand.trail.push([e.timeStamp, x, y])
      while (hand.trail.length > 2 && e.timeStamp - hand.trail[0][0] > 90) hand.trail.shift()
      this.wake()
    })
    const drop = (e: PointerEvent) => {
      const { hand } = this
      if (!hand || hand.id !== e.pointerId) return
      this.hand = undefined
      canvas.classList.remove('dragging')
      if (e.type === 'pointercancel') return
      if (!hand.moved) { const id = e.target === canvas && this.regionAt(...at(e)); return id ? this.pick(id) : undefined }
      const [t, x, y] = hand.trail[0], gone = e.timeStamp - t, still = e.timeStamp - hand.trail.at(-1)![0] > 60
      if (!still && gone > 8 && !calm.matches) this.drift = [clamp((hand.x - x) / gone, -3, 3), clamp((hand.y - y) / gone, -3, 3)]
      this.wake()
    }
    this.box.addEventListener('pointerup', drop)
    this.box.addEventListener('pointercancel', drop)
    this.box.addEventListener('pointerleave', () => this.hover(''))
    canvas.addEventListener('dblclick', (e) => this.zoom(1.8, ...at(e)))
    this.box.addEventListener('wheel', (e) => {
      e.preventDefault()
      // Mice send lines or big steps, trackpads send a stream of small ones, and pinches come with ctrl held.
      const step = clamp(e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1), -160, 160)
      this.zoom(Math.exp(-step * (e.ctrlKey ? 0.01 : 0.0024)), ...at(e))
    }, { passive: false })
    const move = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || !this.inUse() || t.closest('input,select,textarea') || (e.code.startsWith('Arrow') && t.closest('.panel'))) return
      if (move.test(e.code)) { this.trip = undefined; this.pull = undefined; this.keys.add(e.code) }
      else if (e.key === '+' || e.key === '=') this.zoom(1.35)
      else if (e.key === '-' || e.key === '_') this.zoom(1 / 1.35)
      else if (e.code === 'KeyH') this.whole()
      else return
      e.preventDefault()
      this.wake()
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
  }
  private inUse() {
    return this.box.checkVisibility({ visibilityProperty: true }) && !document.querySelector('dialog[open]')
  }

  // ---- Every frame, but only while something's moving ----
  private wake() {
    if (this.frame) return
    this.last = 0
    this.frame = requestAnimationFrame((t) => this.tick(t))
  }
  private tick(now: number) {
    const gap = this.last ? now - this.last : 16, dt = Math.min(50, gap), { cam } = this
    let busy = !!this.hand?.moved
    this.last = now
    if (this.trip) {
      const part = (performance.now() - this.trip.from) / this.trip.time
      cam.view = this.trip.at(part)
      if (part >= 1) this.trip = undefined
      busy = true
    }
    if (this.size) {
      const now = Math.log(cam.view.size), to = Math.log(this.size), left = (to - now) * Math.exp(-dt / 85), done = Math.abs(left) < 0.0012
      this.settle(Math.exp(done ? to : to - left))
      if (done) (this.size = 0), (this.pull = undefined)
      busy = true
    }
    const held = this.inUse() ? this.keys : (this.keys.clear(), this.keys), want = [0, 0]
    for (const k of held) {
      if (k === 'ArrowLeft' || k === 'KeyA') want[0] += 0.42
      if (k === 'ArrowRight' || k === 'KeyD') want[0] -= 0.42
      if (k === 'ArrowUp' || k === 'KeyW') want[1] += 0.42
      if (k === 'ArrowDown' || k === 'KeyS') want[1] -= 0.42
    }
    const { drift } = this
    if (held.size) { const k = 1 - Math.exp(-dt / 90); drift[0] += (want[0] - drift[0]) * k; drift[1] += (want[1] - drift[1]) * k }
    if (drift[0] || drift[1]) {
      cam.slide(drift[0] * dt, drift[1] * dt)
      if (!held.size) { const k = Math.exp(-dt / 260); drift[0] *= k; drift[1] *= k; if (Math.hypot(...drift) < 0.012) this.drift = [0, 0] }
      busy = true
    }
    // Colours ease from one state to the next.
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt / 70)
    let fading = false
    for (const [is, to] of [[this.painter.tint, this.tintTo], [this.painter.state, this.stateTo]]) for (let i = 0; i < is.length; i++) {
      const left = to[i] - is[i]
      if (Math.abs(left) < 0.004) is[i] = to[i]
      else (is[i] += left * ease), (fading = true)
    }
    // On a slow machine, soften the picture while it's moving and sharpen it again when it stops.
    if (busy && gap > 0) {
      this.slow = this.slow * 0.9 + gap * 0.1
      if (this.slow > 27 && this.sharp > 0.5) (this.sharp = Math.max(0.5, this.sharp - 0.1)), (this.slow = 18)
      else if (this.slow < 17.5 && this.sharp < 1 && Math.random() < 0.02) this.sharp += 0.1
    }
    const on = busy || fading
    this.painter.draw(cam, Math.min(2, devicePixelRatio || 1) * (on ? this.sharp : 1))
    this.place()
    this.join()
    this.frame = on || held.size ? requestAnimationFrame((t) => this.tick(t)) : 0
  }
  private place() {
    const { cam } = this, near = cam.view.size / this.home
    this.labels.style.setProperty('--near', clamp(0.94 + (near - 1) * 0.14, 0.9, 1.25).toFixed(3))
    this.labels.classList.toggle('close', near > 1.45)
    if (this.marks.some((m) => !m.wide)) for (const m of this.marks) (m.wide = m.name.offsetWidth), (m.tall = m.name.offsetHeight)
    const taken: [number, number, number, number][] = []
    const rank = (m: Mark) => (m.id === this.chosen ? 9 : m.id === this.over ? 8 : m.rank)
    for (const m of [...this.marks].sort((a, b) => rank(b) - rank(a))) {
      const { x, y, front } = cam.project(m.at), seen = clamp(front / 0.12, 0, 1), s = m.box.style
      s.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
      s.visibility = seen > 0 ? '' : 'hidden'
      s.opacity = seen.toFixed(2)
      s.zIndex = String(rank(m))
      if (!seen) continue
      const spot: [number, number, number, number] = [x - m.wide / 2 - 5, y - 2, x + m.wide / 2 + 5, y + m.tall + 2]
      const clash = rank(m) < 8 && taken.some((o) => o[0] < spot[2] && o[2] > spot[0] && o[1] < spot[3] && o[3] > spot[1])
      m.box.classList.toggle('crowded', clash)
      if (!clash) taken.push(spot)
      if (m.rank > 2) taken.push([x - 21, y - 42, x + 21, y])
    }
  }
  // Dotted crossings from the region you've picked to the neighbours it doesn't share land with.
  private join() {
    const pen = this.links.getContext('2d')!, dots = this.links.width / this.cam.width, { cam } = this
    pen.setTransform(dots, 0, 0, dots, 0, 0)
    pen.clearRect(0, 0, cam.width, cam.height)
    if (!this.chosen) return
    pen.lineWidth = 2.6
    pen.lineCap = 'round'
    pen.setLineDash([0.1, 6])
    for (const id of this.near) {
      if (chart[this.chosen].land.includes(id)) continue
      const from = { ...seats[this.chosen], size: 1 }, to = { ...seats[id], size: 1 }, a = onBall(from), b = onBall(to), far = apart(from, to), n = Math.ceil(far * 30)
      let last: { x: number; y: number } | undefined
      pen.beginPath()
      for (let i = 0; i <= n; i++) {
        const t = i / n, u = Math.sin((1 - t) * far), v = Math.sin(t * far), p = cam.project([0, 1, 2].map((k) => ((a[k] * u + b[k] * v) / Math.sin(far)) * (1 + 0.05 * far * Math.sin(Math.PI * t))) as Vec)
        if (p.front < 0.02) last = undefined
        else { last ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y); last = p }
      }
      pen.strokeStyle = 'rgba(245,236,216,.75)'
      pen.stroke()
    }
  }
}
function tool(d: string) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`
}
