import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Bloom, Finish } from '../engine/finish.ts'
import { Mask, noise, Particles } from '../engine/particles.ts'
import { type Event, type Fight, type Hunter, type Part } from '../rules/fight.ts'
import type { RoomId } from '../rules/campaign.ts'
import { workshop } from './light.ts'
import { berths, rubble } from './ship.ts'

// Two ships from the side, one running and one after it. Everything that moves is worked out from the clock, so a round
// can be cut short without leaving anything half done.
const looks: Record<Hunter, { file: string; size: number }> = { picket: { file: 'raider', size: 1.25 }, hunter: { file: 'hunter', size: 1.75 }, cutter: { file: 'raider', size: 2.15 }, cruiser: { file: 'cruiser', size: 4.4 } }
const apart = [2, 2.7, 3.9, 5.3, 8.5]
// Where things are on them, as fractions of their size. Bow at +z.
const spots: Record<Part, [number, number, number]> = { hull: [0, 0.1, 0], engines: [0, 0.02, -0.42], guns: [0, 0.14, 0.2], clamps: [0, -0.1, 0.36], escort: [0, 0, 0] }
const beat = 950
const v = () => new T.Vector3()
const ease = (n: number) => n * n * (3 - 2 * n)

export class SkirmishView {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private lens = new T.PerspectiveCamera(30, 1, 0.1, 120)
  private finish: Finish
  private us = new T.Group()
  private them = new T.Group()
  private escort?: T.Group
  private wreck: T.InstancedMesh
  private puffs = new Particles(700)
  private flash = new T.PointLight(0xffb060, 0, 9, 1.6)
  private size: number
  // Which way we're facing down the track: a picket's running from us, everybody else is after us.
  private side: number
  private sep: number
  private want: number
  private far = 9
  private running = true
  private last = 0
  private queue: { e: Event; start: number; told?: boolean }[] = []
  private done?: () => void
  onFrame?: () => void
  onEvent?: (e: Event) => void
  ready = false
  constructor(readonly canvas: HTMLCanvasElement, private f: Fight) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.25
    this.finish = new Finish(this.renderer, new Bloom(this.renderer), 4)
    this.side = f.kind === 'picket' ? -1 : 1
    this.sep = this.want = apart[f.gap]
    const { scene } = this, look = looks[f.kind], sun = new T.DirectionalLight(0xffc890, 4.6), rim = new T.DirectionalLight(0x5aa8ff, 2.6), front = new T.DirectionalLight(0xa8c4e0, 2.1)
    this.size = look.size
    sun.position.set(5, 3, -3), rim.position.set(-3, -4, 1), front.position.set(-2, 3, 6)
    scene.environment = workshop(this.renderer)
    scene.environmentIntensity = 0.55
    new T.TextureLoader().load('orbit.webp', (map) => {
      map.colorSpace = T.SRGBColorSpace
      scene.background = map
      scene.backgroundIntensity = 0.42
    })
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), get = (file: string, size: number, into: T.Group) => loader.loadAsync(`ships/${file}.glb`).then(({ scene: model }) => (model.scale.setScalar(size), into.add(model)))
    const all = [get('redbelly', 2.1, this.us), get(look.file, look.size, this.them)]
    if (f.parts.escort) all.push(get('hunter', 1.35, (this.escort = new T.Group())))
    Promise.allSettled(all).then(() => (this.ready = true))
    this.wreck = new T.InstancedMesh(rubble(), new T.MeshStandardMaterial({ color: 0x4a4644, roughness: 0.75, metalness: 0.45, flatShading: true }), 110)
    this.wreck.frustumCulled = false
    scene.add(sun, rim, front, new T.AmbientLight(0x31435c, 0.9), this.us, this.them, this.wreck, this.puffs, this.flash)
    if (this.escort) scene.add(this.escort)
    requestAnimationFrame(this.frame)
  }
  close() {
    this.running = false
    this.scene.traverse((o) => {
      const m = o as T.Mesh
      m.geometry?.dispose()
      for (const x of [m.material ?? []].flat()) x.dispose()
    })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
  // Play a round back. It ends by itself, or when somebody's in a hurry.
  play(events: Event[]) {
    const now = performance.now()
    this.queue = events.map((e, i) => ({ e, start: now + i * beat }))
    return new Promise<void>((ok) => (this.done = ok))
  }
  hurry() {
    for (const q of this.queue) if (!q.told) this.onEvent?.(q.e)
    if (this.done) this.finishRound()
  }
  private finishRound() {
    const ok = this.done
    this.queue = []
    this.done = undefined
    this.want = apart[this.f.held ? 0 : this.f.gap]
    ok?.()
  }
  private at(who: 'us' | Part, [x, y, z]: [number, number, number]) {
    const g = who === 'us' ? this.us : who === 'escort' ? this.escort ?? this.them : this.them, s = who === 'us' ? 2.1 : who === 'escort' ? 1.35 : this.size
    return new T.Vector3(x * s, y * s, z * s).applyMatrix4(g.matrixWorld)
  }
  private room = (id: RoomId) => this.at('us', berths[id])
  private part = (p: Part) => this.at(p, spots[p])
  tag(id: RoomId | Part, ours: boolean) {
    const p = (ours ? this.room(id as RoomId) : this.part(id as Part)).project(this.lens)
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight }
  }
  private bang(at: T.Vector3, age: number, big: number, seed: number) {
    if (age < 0 || age > 1) return
    const { puffs } = this
    puffs.push({ at, size: big * (0.5 + age), color: 0xffd090, alpha: Math.max(0, 1 - age * 4), add: 1, bright: 4 })
    for (let i = 0; i < 12; i++) {
      const a = noise(seed + i) * 6.283, r = big * (0.15 + 0.5 * noise(seed + i + 30)) * (1 - (1 - age) ** 3), p = at.clone().add(new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, (noise(seed + i + 60) - 0.5) * r))
      puffs.push({ at: p, size: big * (0.25 + 0.4 * age), color: i % 3 ? 0x3a3532 : 0xff7a20, alpha: (1 - age) * (i % 3 ? 0.7 : 0.9), add: i % 3 ? 0 : 0.7, mask: Mask.smoke, turn: i + age, bright: i % 3 ? 1 : 2 })
      puffs.push({ at: at.clone().lerp(p, 2.4), along: p.clone().sub(at).multiplyScalar(0.5), size: 0.02, color: 0xffc070, alpha: 1 - age, add: 1, bright: 3 })
    }
    this.flash.position.copy(at).setZ(at.z + 0.7)
    this.flash.intensity = Math.max(this.flash.intensity, 26 * big * (1 - age) ** 2)
  }
  // A burst of shots from one place to another. The ones that miss go past.
  private burst(from: T.Vector3, to: T.Vector3, u: number, n: number, hits: number, color: number, big: number) {
    for (let i = 0; i < n; i++) {
      const start = (i / n) * 0.45, k = (u - start) / 0.22, lands = i < hits, aim = to.clone()
      if (!lands) aim.y += (i % 2 ? 0.75 : -0.7) + noise(i) * 0.3, aim.sub(from).multiplyScalar(2.2).add(from)
      if (k > 0 && k < 1) {
        const path = aim.clone().sub(from)
        this.puffs.push({ at: from.clone().addScaledVector(path, k * 0.85), along: path.multiplyScalar(0.15), size: 0.055, color, alpha: 1, add: 1, bright: 5 })
        this.puffs.push({ at: from, size: 0.5 * (1 - k), color, alpha: 1 - k, add: 1, mask: Mask.star, bright: 3, turn: i })
      }
      if (lands) this.bang(aim, (u - start - 0.22) / 0.36, big, i * 17)
    }
  }
  private show(e: Event, u: number) {
    if (e.kind === 'swarm') {
      const to = this.part(e.at)
      if (e.by.includes('guns')) this.burst(this.room('hangar'), to, u, 5, 5, 0xffa040, e.broke ? 0.75 : 0.45)
      if (e.by.includes('core')) for (let i = 0; i < 4; i++) {
        const k = (u * 2 + i / 4) % 1
        if (u < 0.8) this.puffs.push({ at: this.room('stealth').lerp(to, k), size: 0.25 + k * 0.5, color: 0x50e0ff, alpha: 0.6 * Math.sin(k * 3.14), add: 1, bright: 1.6 })
      }
      if (e.by.includes('helm')) this.lunge = Math.sin(Math.min(1, u * 1.1) * 3.14)
    } else if (e.kind === 'shot') this.burst(this.part('guns'), this.room(e.at as RoomId), u, Math.min(8, e.hits + e.missed), Math.min(8, e.hits), 0xff5030, 0.55)
    else if (e.kind === 'echo') for (let i = 0; i < 14; i++) this.puffs.push({ at: this.room('lab').add(new T.Vector3((i / 14 - 0.5) * 2, 0.8 * u, -0.5 - u)), size: 0.55, color: 0x50e0ff, alpha: 0.35 * (1 - u), add: 1 })
    else if (e.kind === 'mend') for (let i = 0; i < 5; i++) this.puffs.push({ at: this.room(e.room).add(new T.Vector3((noise(i) - 0.5) * 0.3, (noise(i + 5) - 0.5) * 0.2, 0.15)), size: 0.16, color: 0xa0e0ff, alpha: noise(Math.floor(u * 22) + i * 7) > 0.55 ? 1 : 0, add: 1, mask: Mask.star, bright: 4 })
    else if (e.kind === 'cut') this.bang(this.part('clamps').lerp(this.room('hangar'), 0.5), u, 0.5, 5)
    else if (e.kind === 'call') for (let i = 0; i < 3; i++) this.puffs.push({ at: this.part('hull').add(new T.Vector3(0, 0.25, 0)), size: ((u * 2 + i / 3) % 1) * 2.2, color: e.jammed ? 0x50e0ff : 0xff5030, alpha: 0.3 * (1 - ((u * 2 + i / 3) % 1)), add: 1 })
    else if (e.kind === 'clamp') this.lines(e.on, Math.min(1, u * 1.6), e.missed)
  }
  private lunge = 0
  // Cables, with something heavy on the end.
  private lines(on: number, k: number, missed = 0) {
    for (let i = 0; i < on + missed; i++) {
      const from = this.part('clamps'), to = this.room((['hangar', 'reactor', 'training'] as RoomId[])[i % 3])
      if (i >= on) to.y -= 0.9
      const path = to.sub(from).multiplyScalar(k)
      this.puffs.push({ at: from, along: path, size: 0.022, color: 0xb8c0c8, alpha: 0.9, bright: 1.4 })
      this.puffs.push({ at: from.clone().add(path), size: 0.16, color: 0xffb43b, alpha: 0.9, add: 0.6, bright: 2 })
    }
  }
  private frame = (now: number) => {
    if (!this.running) return
    requestAnimationFrame(this.frame)
    const gap = Math.min(100, now - this.last || 16), width = this.canvas.clientWidth, height = this.canvas.clientHeight, sharp = Math.min(devicePixelRatio, 1.6)
    this.last = now
    if (!width || !height) return
    if (this.canvas.width !== Math.floor(width * sharp) || this.canvas.height !== Math.floor(height * sharp)) {
      this.renderer.setPixelRatio(sharp)
      this.renderer.setSize(width, height, false)
      this.lens.aspect = width / height
    }
    const cur = this.queue.findLast((q) => q.start && now >= q.start), k = 1 - Math.exp(-gap / 380), { side, f } = this
    if (cur?.e.kind === 'move') this.want = apart[cur.e.to]
    this.sep += (this.want - this.sep) * k
    this.lunge *= Math.exp(-gap / 200)
    this.flash.intensity = 0
    this.puffs.begin()
    // Where everybody is.
    const s = this.sep, bob = (n: number) => Math.sin(now / 1900 + n) * 0.03, big = this.size > 3 ? 1.1 : 0
    this.us.position.set(side * (s / 2 + big / 2) - side * this.lunge * s * 0.3, bob(0) + this.lunge * 0.25, 0.25)
    this.them.position.set(-side * (s / 2 + big), 0.18 + bob(2), -0.45 - big)
    // Bows to the right for whoever's running, and everybody a little turned to the light.
    this.us.rotation.set(bob(4), Math.PI / 2 - 0.16, bob(1) * 0.8 - this.lunge * 0.4)
    this.them.rotation.set(0, Math.PI / 2 - 0.1, bob(5))
    if (this.escort) {
      this.escort.visible = !!f.parts.escort || !!cur
      this.escort.position.set(-side * (s / 2 + 0.7), -0.66 + bob(7), 0.3)
      this.escort.rotation.set(0, Math.PI / 2 - 0.2, 0)
      this.escort.updateMatrixWorld()
    }
    this.us.updateMatrixWorld()
    this.them.updateMatrixWorld()
    const need = (Math.min(s, 6) + 4 + big * 2.4) / (0.536 * Math.min(1.9, this.lens.aspect))
    this.far += (need - this.far) * k
    this.lens.position.set(Math.sin(now / 9000) * 0.35, 1.1, this.far)
    this.lens.lookAt(0, 0, 0)
    // The orders are along the bottom, so the ships sit above the middle.
    this.lens.setViewOffset(width, height, 0, height * 0.13, width, height)
    this.lens.updateMatrixWorld()
    // Engines, and whatever's on fire.
    const engine = (at: T.Vector3, size: number, power: number, color: number) => {
      const flick = 0.9 + 0.1 * Math.sin(now / 40 + size * 9)
      this.puffs.push({ at, size: size * flick, color, alpha: 0.85, add: 1, bright: 2.4 })
      this.puffs.push({ at, along: new T.Vector3(-size * (1.2 + power * 0.5), 0, 0), size: size * 0.5, color, alpha: 0.32, add: 1, bright: 1.6 })
    }
    for (const x of [-0.07, 0.07]) engine(this.at('us', [x, 0.01, -0.5]), 0.26, f.power.helm, 0xe86a34)
    const drive = (f.parts.engines ?? 0) / (f.whole.engines ?? 1)
    if (drive) for (const x of [-0.08, 0.08]) engine(this.at('hull', [x, 0.02, -0.49]), 0.13 * this.size, drive * 3, 0x70a8ff)
    const fire = (at: T.Vector3, seed: number) => {
      for (let i = 0; i < 7; i++) {
        const u = (now / 1500 + i / 7 + noise(seed)) % 1
        this.puffs.push({ at: at.clone().add(new T.Vector3(-u * 0.9, u * 0.12 * (noise(i + seed) - 0.3), 0.1)), size: 0.14 + u * 0.35, color: u < 0.3 ? 0xff7a20 : 0x24211f, alpha: (1 - u) * 0.65, add: u < 0.3 ? 0.8 : 0, mask: Mask.smoke, turn: i + u, bright: u < 0.3 ? 2.2 : 1 })
      }
    }
    for (const [id, r] of Object.entries(f.rooms)) if (r.hurt && !this.queue.some((q) => q.start > now && q.e.kind === 'shot' && q.e.at === id)) fire(this.room(id as RoomId), id.length)
    for (const p of ['engines', 'guns', 'clamps'] as Part[]) if (f.parts[p] === 0) fire(this.part(p), p.length + 20)
    if (f.held && !cur) this.lines(f.held, 1)
    // The round, as it's played.
    if (this.queue.length) {
      for (const q of this.queue) {
        const u = (now - q.start) / (beat * 1.25)
        if (u < 0 || u > 1) continue
        if (!q.told) (q.told = true), this.onEvent?.(q.e)
        this.show(q.e, ease(u) * 0.35 + u * 0.65)
      }
      if (now > this.queue.at(-1)!.start + beat * 1.25) this.finishRound()
    }
    this.puffs.end()
    // The wreckage goes by faster the harder she's pushed.
    const m = new T.Matrix4(), q = new T.Quaternion(), ax = v(), run = now * 0.0011
    for (let i = 0; i < 110; i++) {
      const z = -1.5 - noise(i * 7) * 14, near = i % 28 === 0, w = 34, x = ((noise(i * 3) * w - run * (0.6 + noise(i) * 0.7)) % w + w) % w - w / 2, size = 0.03 + noise(i * 13) ** 4 * 0.3
      q.setFromAxisAngle(ax.set(noise(i), noise(i + 9), noise(i + 5)).normalize(), now * 0.0003 * (noise(i * 2) - 0.4) + i)
      this.wreck.setMatrixAt(i, m.compose(new T.Vector3(x, (noise(i * 11) - 0.5) * (near ? 5 : 9), near ? 1.6 : z), q, new T.Vector3(size, size, size * 1.6).multiplyScalar(near ? 0.5 : 1)))
    }
    this.wreck.instanceMatrix.needsUpdate = true
    this.finish.render(this.scene, this.lens)
    this.onFrame?.()
  }
}
