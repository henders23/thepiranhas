import * as T from 'three'
import { fieldHeight, fieldWidth, heightAt } from '../rules/battlefield.ts'
import { distance, living, present, spotted, visible, type Cue, type Tactical } from '../rules/tactics.ts'
import { gunId } from '../rules/units.ts'
import { ageSight } from '../engine/deckLight.ts'
import { BlastFX } from '../engine/blastFX.ts'
import { Bloom, Finish } from '../engine/finish.ts'
import { Gunfire, Stains } from '../engine/gunfire.ts'
import { Dressing, kitReady, loadKit, onKit } from '../engine/kit.ts'
import { flesh } from '../engine/particles.ts'
import { join, pose, sequence, tileX, tileZ } from '../engine/playback.ts'
import { fill, muster, onModels, outline, soldier } from '../engine/soldier.ts'
import { bodyScale } from '../engine/soldierMotion.ts'
import { dress } from './dress.ts'
import { workshop } from './light.ts'
import { Around } from './around.ts'
import { fullSize } from '../engine/sculpt.ts'
import { Quality, type Choice } from './quality.ts'

const larger = 2.3
type Overlay = { reach?: Set<number>; watch?: Set<number>; danger?: Set<number>; path?: number[]; exits?: number[]; marks?: number[]; bonus?: number[]; at?: number }
type Actor = { group: T.Group; ring: T.Mesh; model?: NonNullable<ReturnType<typeof soldier>>; facing: number }
const teal = 0x4fd6c2, red = 0xff4b2e, amber = 0xffb43b

// A patch of floor, coloured in with a line round the outside.
class Patch extends T.Group {
  private inside: T.InstancedMesh
  private edge: T.InstancedMesh
  constructor(color: number, alpha: number, line: number, private lift = 0.03) {
    super()
    const paint = (opacity: number) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })
    this.inside = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paint(alpha), 400)
    this.edge = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paint(line), 1200)
    for (const m of [this.inside, this.edge]) (m.frustumCulled = false), (m.renderOrder = 2), this.add(m)
  }
  set(t: Tactical, tiles?: Iterable<number>) {
    const all = new Set(tiles ?? []), m = new T.Matrix4()
    let n = 0, e = 0
    for (const p of all) {
      const x = tileX(p, t.field), z = tileZ(p, t.field), y = heightAt(t.field, p) + this.lift
      this.inside.setMatrixAt(n++, m.makeTranslation(x, y, z))
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = (p % fieldWidth) + dx, r = Math.floor(p / fieldWidth) + dz
        if (c >= 0 && r >= 0 && c < fieldWidth && r < fieldHeight && all.has(r * fieldWidth + c)) continue
        this.edge.setMatrixAt(e++, m.makeScale(dx ? 0.05 : 1, 1, dz ? 0.05 : 1).setPosition(x + dx * 0.475, y + 0.004, z + dz * 0.475))
      }
    }
    this.inside.count = n
    this.edge.count = e
    this.inside.instanceMatrix.needsUpdate = this.edge.instanceMatrix.needsUpdate = true
  }
}

export class BattleView {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  readonly lens = new T.PerspectiveCamera(30, 1, 0.5, 90)
  private finish: Finish
  private set = new Dressing()
  private around = new Around()
  readonly quality = new Quality()
  private tick = 0
  private shake = 0
  private people = new T.Group()
  private shots = new Gunfire()
  private blast = new BlastFX()
  private stains = new Stains()
  private lamp = new T.PointLight(0xffffff, 0, 9, 1.6)
  private key = new T.DirectionalLight(0xfff0dc, 3.1)
  private reach = new Patch(teal, 0.05, 0.5)
  private watch = new Patch(red, 0.075, 0.5, 0.036)
  private danger = new Patch(amber, 0.3, 0.95, 0.045)
  private way = new Patch(0x9fd87a, 0.06, 0.6, 0.026)
  private dots = new T.InstancedMesh(new T.CircleGeometry(0.09, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }), 60)
  private cursor = new T.Mesh(new T.RingGeometry(0.4, 0.47, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false, depthWrite: false }))
  private pins = new T.Group()
  // The light a Longarm keeps on whoever it's charging for.
  private beams = [0, 1].map(() => new T.Mesh(new T.BoxGeometry(0.022, 0.022, 1).translate(0, 0, 0.5), new T.MeshBasicMaterial({ color: new T.Color(0xc45cff).multiplyScalar(2.4), transparent: true, blending: T.AdditiveBlending, depthWrite: false })))
  private actors: Actor[] = []
  private track = sequence([])
  private start = 0
  private last = 0
  private scars: number[] = []
  private landed = -1
  private t?: Tactical
  private running = false
  private gone = false
  // The camera, and where it's heading.
  private eye = { x: 0, z: 1, turn: 0.42, far: 21 }
  private aim = { x: 0, z: 1, turn: 0.42, far: 21 }
  // Called as each cue comes up, for sounds and floating words.
  onCue?: (cue: Cue, stage: 'start' | 'land') => void
  onFrame?: () => void
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.42
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.finish = new Finish(this.renderer, new Bloom(this.renderer), this.quality.step.samples)
    const { scene, key } = this
    scene.background = new T.Color(0x07090c)
    scene.environment = workshop(this.renderer)
    scene.environmentIntensity = 0.42
    key.position.set(6, 10, -4)
    key.castShadow = true
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 30 })
    key.shadow.normalBias = 0.017
    key.shadow.bias = -0.0002
    const cool = new T.DirectionalLight(0xb4cbe6, 1.7), back = new T.DirectionalLight(0xa4dcff, 1)
    cool.position.set(-5, 4, 6)
    back.position.set(0, 0, -3)
    this.dots.frustumCulled = false
    this.dots.count = 0
    this.dots.renderOrder = this.cursor.renderOrder = 3
    this.cursor.visible = false
    scene.add(new T.HemisphereLight(0xd5dde2, 0x3a332c, 0.62), key, cool, back, this.lamp, this.around, this.set, this.people, this.stains, this.shots, this.blast, this.way, this.reach, this.watch, this.danger, this.dots, this.cursor, this.pins, ...this.beams)
    this.tune()
    loadKit(false)
    onKit(() => this.t && !this.gone && this.refresh(true))
    onModels(() => this.t && !this.gone && this.refresh(true))
  }
  // Take up whatever the quality's set to.
  private tune() {
    const { step } = this.quality, { shadow } = this.key
    fullSize(step.name === 'high')
    this.finish.edges(step.samples)
    this.finish.airy = step.air
    if (shadow.mapSize.x !== step.shadow) {
      shadow.mapSize.set(step.shadow, step.shadow)
      shadow.map?.dispose()
      shadow.map = null
    }
    this.renderer.shadowMap.needsUpdate = true
  }
  graphics(choice: Choice) {
    this.quality.set(choice)
    this.tune()
  }
  get ready() {
    return !!this.t && kitReady(false) && this.actors.length === this.t.units.length && this.actors.every((a) => a.model)
  }
  get busy() {
    return performance.now() - this.start < this.track.duration
  }
  show(t: Tactical) {
    this.t = t
    this.people.clear()
    this.actors = []
    this.scars = []
    this.track = sequence([])
    const home = t.units.filter((u) => u.crew)
    const x = home.reduce((n, u) => n + tileX(u.pos, t.field), 0) / (home.length || 1), z = home.reduce((n, u) => n + tileZ(u.pos, t.field), 0) / (home.length || 1)
    this.aim = { x: x * 0.55, z: z * 0.55, turn: 0.42, far: 21 }
    this.eye = { ...this.aim, far: 27, turn: 0.1 }
    this.refresh(true)
    if (!this.running) (this.running = true), requestAnimationFrame(this.frame)
  }
  stop() {
    this.running = false
    this.gone = true
    this.finish.dispose()
    this.renderer.dispose()
  }
  // Pick up whatever the rules have just done, and play it.
  refresh(atOnce = false) {
    const t = this.t!
    fill.value = 0.56
    outline.value = 0.3
    muster(t.units, false)
    t.units.forEach((u, i) => {
      let a = this.actors[i]
      if (!a) {
        const group = new T.Group(), ring = new T.Mesh(new T.RingGeometry(0.36, 0.42, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: u.hostile ? red : u.crew ? teal : amber, transparent: true, toneMapped: false, depthWrite: false }))
        ring.renderOrder = 3
        this.people.add(group, ring)
        this.actors[i] = a = { group, ring, facing: Math.atan2(u.face[0], u.face[1]) }
      }
      if (!a.model) {
        const model = soldier(u, false)
        if (model) {
          a.model = model as Actor['model']
          a.group.add(model.holder)
        }
      }
      ;(a.ring.material as T.MeshBasicMaterial).color.setHex(u.hostile ? red : u.crew ? teal : amber)
    })
    if (t.cues.length) {
      const now = performance.now(), cues = t.cues.splice(0), { track } = join(this.track, cues, now - this.start)
      for (const c of cues) if (c.kind === 'blast') this.scars.push(c.to)
      if (!(now - this.start < this.track.duration)) (this.start = now), (this.landed = -1)
      this.track = track
    }
    this.around.show(t.field.look)
    if (kitReady(false)) dress(this.set, t, atOnce)
  }
  overlay(o: Overlay) {
    const t = this.t!
    this.reach.set(t, o.reach)
    this.watch.set(t, o.watch)
    this.danger.set(t, o.danger)
    this.way.set(t, o.exits)
    const m = new T.Matrix4()
    this.dots.count = 0
    for (const p of o.path ?? []) this.dots.setMatrixAt(this.dots.count++, m.makeTranslation(tileX(p, t.field), heightAt(t.field, p) + 0.05, tileZ(p, t.field)))
    this.dots.instanceMatrix.needsUpdate = true
    this.cursor.visible = (o.at ?? -1) >= 0
    if (this.cursor.visible) this.cursor.position.set(tileX(o.at!, t.field), heightAt(t.field, o.at!) + 0.055, tileZ(o.at!, t.field))
    this.pins.clear()
    for (const p of [...(o.marks ?? []), ...(o.bonus ?? [])]) {
      const pin = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial({ color: o.bonus?.includes(p) ? teal : amber, toneMapped: false }))
      pin.position.set(tileX(p, t.field), heightAt(t.field, p) + 1.5, tileZ(p, t.field))
      this.pins.add(pin)
    }
  }
  focus(p: number, near = false) {
    const t = this.t!
    this.aim.x = tileX(p, t.field)
    this.aim.z = tileZ(p, t.field)
    if (near) this.aim.far = Math.min(this.aim.far, 17)
  }
  turn(by: number) {
    this.aim.turn += by
  }
  zoom(by: number) {
    this.aim.far = T.MathUtils.clamp(this.aim.far * by, 6.5, 32)
  }
  // By so much of the screen.
  pan(dx: number, dy: number) {
    const a = this.aim, k = a.far * 0.6, s = Math.sin(this.eye.turn), c = Math.cos(this.eye.turn)
    a.x = T.MathUtils.clamp(a.x + (dx * c + dy * s * 1.3) * k, -fieldWidth / 2, fieldWidth / 2)
    a.z = T.MathUtils.clamp(a.z + (-dx * s + dy * c * 1.3) * k, -fieldHeight / 2, fieldHeight / 2)
  }
  // The tile under a point on the screen. The figures stand up, so they count as well.
  pick(px: number, py: number) {
    const t = this.t!, box = this.canvas.getBoundingClientRect(), at = new T.Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2)
    let best = -1, near = 0.42
    for (const u of t.units) {
      if (!present(u) || u.carried || (u.hostile && (!u.hp || !spotted(t, u.pos)))) continue
      const y = heightAt(t.field, u.pos), v = new T.Vector3(tileX(u.pos, t.field), y + (u.hp ? 0.55 : 0.1), tileZ(u.pos, t.field)).project(this.lens)
      const high = Math.abs(v.y - at.y) * this.eye.far * 0.27, wide = Math.abs(v.x - at.x) * this.lens.aspect * this.eye.far * 0.27, d = Math.hypot(wide, high * 0.62)
      if (d < near) (near = d), (best = u.pos)
    }
    if (best >= 0) return best
    const ray = new T.Raycaster(), hit = new T.Vector3()
    ray.setFromCamera(at, this.lens)
    for (const y of [0.32, 0]) {
      if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), hit)) continue
      const c = Math.floor(hit.x + fieldWidth / 2), r = Math.floor(hit.z + fieldHeight / 2)
      if (c < 0 || r < 0 || c >= fieldWidth || r >= fieldHeight) continue
      const p = r * fieldWidth + c
      if (heightAt(t.field, p) === y) return p
    }
    return -1
  }
  project(p: { x: number; y: number; z: number }) {
    const v = new T.Vector3(p.x, p.y, p.z).project(this.lens)
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }
  }
  // Where somebody's head is on the screen, or nothing if they can't be seen.
  head(i: number) {
    const a = this.actors[i]
    if (!a || !a.group.visible) return
    return this.project({ x: a.group.position.x, y: a.group.position.y + (this.t!.units[i].hp ? 1.62 : 0.5), z: a.group.position.z })
  }
  private frame = (now: number) => {
    if (!this.running) return
    requestAnimationFrame(this.frame)
    const t = this.t!, { step } = this.quality, moving = this.busy || (['x', 'z', 'turn', 'far'] as const).some((k) => Math.abs(this.eye[k] - this.aim[k]) > 0.002)
    this.tick++
    // Nobody's doing anything, so a slow machine can have a rest every other frame.
    if (!moving && this.tick % step.idleEvery) return
    const real = now - this.last || 16, gap = Math.min(100, real)
    this.last = now
    if (this.ready && (moving || step.idleEvery < 2) && this.quality.watch(real)) this.tune()
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight, sharp = Math.min(devicePixelRatio * Math.min(1, step.sharp), step.sharp)
    if (!width || !height) return
    if (this.canvas.width !== Math.floor(width * sharp) || this.canvas.height !== Math.floor(height * sharp)) {
      this.renderer.setPixelRatio(sharp)
      this.renderer.setSize(width, height, false)
      this.lens.aspect = width / height
      this.lens.updateProjectionMatrix()
    }
    const k = 1 - Math.exp(-gap / 130), e = this.eye, a = this.aim
    for (const key of ['x', 'z', 'turn', 'far'] as const) e[key] += (a[key] - e[key]) * k
    // From a long way up it's a plan. Close to, you're nearly in it.
    const near = T.MathUtils.clamp((21 - e.far) / 14.5, 0, 1), tilt = 0.93 - 0.4 * near * near * (3 - 2 * near), jolt = (this.shake *= Math.exp(-gap / 130))
    this.lens.position.set(e.x + Math.sin(e.turn) * Math.cos(tilt) * e.far, Math.sin(tilt) * e.far, e.z + Math.cos(e.turn) * Math.cos(tilt) * e.far)
    if (jolt > 0.002) this.lens.position.add(new T.Vector3(Math.sin(now * 0.071), Math.sin(now * 0.093), Math.sin(now * 0.083)).multiplyScalar(jolt))
    this.lens.lookAt(e.x, 0.2 + 0.35 * near, e.z)
    this.lens.updateMatrixWorld()
    this.people.visible = kitReady(false)
    ageSight(gap)
    const time = Math.min(now - this.start, this.track.duration), clip = this.track.clips.find((c) => time >= c.start && time < c.start + c.length)
    this.track.clips.forEach((c, i) => {
      const begun = i * 2, hit = begun + 1
      if (now - this.start >= c.start && this.landed < begun) (this.landed = begun), this.onCue?.(c.cue, 'start')
      if (now - this.start >= c.start + c.length * 0.47 && this.landed === begun) (this.landed = hit), this.onCue?.(c.cue, 'land')
    })
    this.blast.paint(t, this.track, time)
    this.shots.visible = false
    let beams = 0
    for (const b of this.beams) b.visible = false
    const poses = t.units.map((_, i) => pose(t, i, this.track, time))
    poses.forEach((p, i) => {
      const u = t.units[i], actor = this.actors[i]
      if (!actor) return
      // Nobody stands looking at nothing. Guards look where the rules say, and everybody else looks at trouble.
      let to = p.angle
      if (!p.busy && u.hp > 0) {
        if (u.hostile && !u.alert) to = Math.atan2(u.face[0], u.face[1])
        else {
          const foe = living(t, !u.hostile).filter((v) => visible(t, u.pos, v.pos) && (u.hostile || spotted(t, v.pos))).sort((x, y) => distance(u.pos, x.pos) - distance(u.pos, y.pos))[0]
          to = foe && foe.pos !== u.pos ? Math.atan2(tileX(foe.pos, t.field) - p.x, tileZ(foe.pos, t.field) - p.z) : actor.facing
        }
      }
      const off = Math.atan2(Math.sin(to - actor.facing), Math.cos(to - actor.facing))
      actor.facing += off * (1 - Math.exp(-gap / (p.busy ? 45 : 150)))
      p.angle = actor.facing
      const shown = (p.alive || u.held) && !u.carried && !u.left && !u.inbound && !!actor.model
      actor.group.visible = shown
      actor.ring.visible = shown && p.fall < 0.2 && !u.held
      if (!shown) return
      if (u.held) Object.assign(p, { fall: 0, crouch: 0, stowed: true, alive: true })
      const model = actor.model!, { holder } = model, whole = 'whole' in model
      if (!whole) p.stride /= larger
      const base = actor.group.position.set(p.x + Math.sin(p.angle) * p.lunge * 0.5, p.y, p.z + Math.cos(p.angle) * p.lunge * 0.5)
      actor.ring.position.set(base.x, base.y + 0.05, base.z)
      const chosen = t.units.indexOf(u) === t.selected && !u.hostile
      actor.ring.scale.setScalar(chosen ? 1.12 + 0.05 * Math.sin(now / 180) : u.watch ? 1.05 : 0.86)
      ;(actor.ring.material as T.MeshBasicMaterial).opacity = chosen ? 1 : 0.55
      const muzzle = model.animate(p as never, now * 0.003 + i * 2.3)
      const s = whole ? 1 : bodyScale * larger
      holder.scale.setScalar(s)
      holder.rotation.order = 'YXZ'
      holder.rotation.set(0, p.angle, 0)
      holder.position.set(0, 0, 0)
      actor.group.updateMatrixWorld(true)
      if (p.fall > 0) model.land?.(base.y, p.fall)
      const after = u.lock >= 0 && u.hp > 0 && !this.busy && muzzle ? this.actors[u.lock] : undefined, beam = this.beams[beams]
      if (after?.group.visible && beam) {
        beams++
        beam.visible = true
        ;(muzzle as T.Object3D).getWorldPosition(beam.position)
        const to = after.group.position.clone().setY(after.group.position.y + 0.95)
        beam.lookAt(to)
        beam.scale.set(1, 1, beam.position.distanceTo(to))
        ;(beam.material as T.MeshBasicMaterial).opacity = 0.5 + 0.3 * Math.sin(now / 70)
      }
      if (clip?.cue.kind === 'fire' && clip.cue.actor === i && muzzle) {
        this.shots.visible = true
        this.shots.paint(clip.cue, (time - clip.start) / clip.length, u.hostile, (muzzle as T.Object3D).getWorldPosition(new T.Vector3()), gunId(u), t.field, flesh(t.units[clip.cue.target]?.body))
      }
    })
    this.stains.paint(t, poses, this.scars)
    const flash = this.blast.flash.power ? this.blast.flash : this.shots.visible ? this.shots.flash : undefined
    this.lamp.intensity = flash?.power ?? 0
    if (flash?.power) this.lamp.position.copy(flash.at), this.lamp.color.setHex(flash.color)
    this.pins.children.forEach((pin) => ((pin.rotation.y = now / 700), (pin.position.y += Math.sin(now / 400) * 0.0016)))
    // Whatever's just gone off lights up the dust as well as the walls.
    this.finish.flash.at.copy(this.lamp.position)
    this.finish.flash.color.copy(this.lamp.color).multiplyScalar(this.lamp.intensity * 0.035)
    if (this.blast.flash.power > 40) this.shake = Math.max(this.shake, 0.14)
    if (this.tick % step.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true
    this.finish.render(this.scene, this.lens)
    this.onFrame?.()
  }
}
