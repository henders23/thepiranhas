import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Bloom, Finish } from '../engine/finish.ts'
import { noise } from '../engine/particles.ts'
import { workshop } from './light.ts'
import type { RoomId } from '../rules/campaign.ts'

// The Redbelly, hiding in the wreckage. She was the Kestrel in Rangers, before the current one.
// Where each room is on her, as fractions of her size. Bow at +z.
export const berths: Record<RoomId, [number, number, number]> = {
  comms: [0, 0.2, -0.14], stealth: [0, 0, 0.45], training: [0.12, -0.02, 0.2], medbay: [-0.12, 0.1, 0.16], lab: [0.2, 0, -0.02], workshop: [-0.2, 0.08, -0.12], hangar: [0.05, -0.16, 0], reactor: [0.05, 0.06, -0.42],
}
// A lump of something that used to be part of something else.
export function rubble() {
  const rock = new T.IcosahedronGeometry(1, 0), at = rock.attributes.position
  for (let i = 0; i < at.count; i++) {
    const k = 0.7 + 0.5 * noise(Math.round(at.getX(i) * 9) * 7 + Math.round(at.getY(i) * 9) * 13 + Math.round(at.getZ(i) * 9) * 29)
    at.setXYZ(i, at.getX(i) * k, at.getY(i) * k * 0.55, at.getZ(i) * k)
  }
  rock.computeVertexNormals()
  return rock
}
export class ShipView {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private lens = new T.PerspectiveCamera(30, 1, 0.1, 80)
  private finish: Finish
  private ship = new T.Group()
  private cruiser = new T.Group()
  private wreck: T.InstancedMesh
  private glow: T.Sprite[] = []
  private running = false
  private last = 0
  private eye = { turn: 0.9, tilt: 0.24, far: 4.6, x: 0, y: 0 }
  private aim = { ...this.eye }
  private drag?: { x: number; y: number }
  loaded = false
  onFrame?: () => void
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.25
    this.finish = new Finish(this.renderer, new Bloom(this.renderer), 4)
    const { scene } = this, sun = new T.DirectionalLight(0xffc890, 5.2), rim = new T.DirectionalLight(0x5aa8ff, 3.2), front = new T.DirectionalLight(0xa8c4e0, 1.1)
    // The sun's coming up over the edge of the planet, low and to the right.
    sun.position.set(5, 2.4, -3)
    rim.position.set(3, -4, 1)
    front.position.set(-3, 2, 5)
    this.lights = [sun, rim, front]
    scene.environment = workshop(this.renderer)
    scene.environmentIntensity = 0.5
    new T.TextureLoader().load('orbit.webp', (map) => {
      map.colorSpace = T.SRGBColorSpace
      this.sky = map
      scene.background = map
      scene.backgroundIntensity = 0.55
      this.fit()
    })
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    loader.loadAsync('ships/redbelly.glb').then(({ scene: model }) => {
      model.scale.setScalar(2.1)
      this.ship.add(model)
      this.loaded = true
    })
    loader.loadAsync('ships/cruiser.glb').then(({ scene: model }) => this.cruiser.add(model))
    this.cruiser.position.set(-7, 2.6, -16)
    this.cruiser.rotation.y = 1.9
    this.cruiser.scale.setScalar(2.4)
    // Bits of whatever used to be up here.
    this.wreck = new T.InstancedMesh(rubble(), new T.MeshStandardMaterial({ color: 0x4a4644, roughness: 0.75, metalness: 0.45, flatShading: true }), 150)
    this.wreck.frustumCulled = false
    for (const x of [-0.13, 0.13]) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), color: 0xe86a34, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, transparent: true }))
      s.position.set(x * 1.4, 0.02, -1.1)
      this.glow.push(s)
      this.ship.add(s)
    }
    scene.add(sun, rim, front, new T.AmbientLight(0x31435c, 0.9), this.ship, this.cruiser, this.wreck)
    canvas.addEventListener('pointerdown', (e) => (this.drag = { x: e.clientX, y: e.clientY }))
    addEventListener('pointerup', () => (this.drag = undefined))
    addEventListener('pointermove', (e) => {
      if (!this.drag) return
      this.aim.turn -= (e.clientX - this.drag.x) * 0.006
      this.aim.tilt = T.MathUtils.clamp(this.aim.tilt + (e.clientY - this.drag.y) * 0.004, -0.5, 1.1)
      this.drag = { x: e.clientX, y: e.clientY }
    })
  }
  private lights: T.Light[]
  private sky?: T.Texture
  private fit() {
    if (!this.sky) return
    // Fill the frame and keep the planet on the right.
    const a = this.lens.aspect, b = 16 / 9
    this.sky.matrixAutoUpdate = true
    this.sky.repeat.set(Math.min(1, a / b), Math.min(1, b / a))
    this.sky.offset.set(1 - this.sky.repeat.x, (1 - this.sky.repeat.y) / 2)
  }
  look(where: 'title' | 'ship') {
    // Move the view across, so she's in the part of the screen nothing's written on.
    this.aim = where === 'title' ? { turn: 0.72, tilt: 0.16, far: 4.6, x: 0.2, y: 0.02 } : { turn: 1.18, tilt: 0.5, far: 5, x: -0.17, y: 0 }
  }
  run() {
    if (this.running) return
    this.running = true
    requestAnimationFrame(this.frame)
  }
  pause() {
    this.running = false
  }
  tag(id: RoomId) {
    const [x, y, z] = berths[id], v = new T.Vector3(x * 2.1, y * 2.1, z * 2.1).applyMatrix4(this.ship.matrixWorld).project(this.lens)
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }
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
      this.fit()
    }
    const e = this.eye, k = 1 - Math.exp(-gap / 420)
    for (const key of ['turn', 'tilt', 'far', 'x', 'y'] as const) e[key] += (this.aim[key] - e[key]) * k
    if (!this.drag) this.aim.turn += gap * 0.000012
    const { far } = e
    this.lens.position.set(Math.sin(e.turn) * Math.cos(e.tilt) * far, Math.sin(e.tilt) * far, Math.cos(e.turn) * Math.cos(e.tilt) * far)
    this.lens.lookAt(0, 0, 0)
    this.lens.setViewOffset(width, height, -width * e.x, height * e.y, width, height)
    // The light stays with the picture behind, however you turn her.
    this.lights.forEach((l, i) => l.position.set(...([[5, 2.2, -3], [3, -4, 1], [-3, 2, 5]][i] as [number, number, number])).applyQuaternion(this.lens.quaternion))
    this.ship.position.y = Math.sin(now / 2600) * 0.02
    this.ship.rotation.z = Math.sin(now / 3400) * 0.018
    this.ship.updateMatrixWorld()
    this.glow.forEach((s, i) => s.scale.setScalar(0.2 + 0.015 * Math.sin(now / 90 + i * 2)))
    this.cruiser.position.x = -7 + ((now / 9000) % 26) - 6
    const m = new T.Matrix4(), q = new T.Quaternion(), ax = new T.Vector3()
    for (let i = 0; i < 150; i++) {
      const a = noise(i * 3) * 6.28, r = 3.1 + noise(i * 7) * 9, y = (noise(i * 11) - 0.5) * 3.4, s = 0.02 + noise(i * 13) ** 5 * 0.2
      q.setFromAxisAngle(ax.set(noise(i), noise(i + 9), noise(i + 5)).normalize(), now * 0.00012 * (noise(i * 2) - 0.4) + i)
      this.wreck.setMatrixAt(i, m.compose(new T.Vector3(Math.cos(a + now * 0.000006) * r, y, Math.sin(a + now * 0.000006) * r), q, new T.Vector3(s, s, s * 1.6)))
    }
    this.wreck.instanceMatrix.needsUpdate = true
    this.finish.render(this.scene, this.lens)
    this.onFrame?.()
  }
}
function halo() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.25, 'rgba(255,255,255,.5)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
