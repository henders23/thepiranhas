import * as T from 'three'
import { fieldHeight, fieldWidth } from '../rules/battlefield.ts'
import { bar, box, cup, hose, Maker, plating } from '../engine/mech.ts'
import { noise } from '../engine/particles.ts'
import { siteFinish, siteFragment, siteLight, siteUniforms, siteVertex } from '../engine/deckLight.ts'
import { dirt } from '../engine/surfaces.ts'

// What's past the edge of the fight: the rest of the place, seen from above and going off into the dark. One big floor
// and four sorts of roof, so it's five draw calls however far it goes.
const still = () => new T.Matrix4()
const shapes: ((m: Maker) => void)[] = [
  // A roof with plant on it.
  (m) => {
    m.on('a').put('paint', box(2.6, 1, 2.2, 0.06), [0, 0.5, 0]).put('steel', box(2.7, 0.08, 2.3, 0.03), [0, 1, 0]).put('dark', box(0.8, 0.3, 0.6, 0.04), [-0.6, 1.17, 0.4]).put('paint', box(0.6, 0.22, 0.9, 0.04), [0.65, 1.13, -0.3])
    for (const x of [-0.8, -0.4]) m.put('steel', cup(0.16, 0.12, 0.02, 0.08), [x, 1.36, 0.4])
    m.put('steel', hose([[0.65, 1.2, 0.2], [0.65, 1.3, 0.6], [0.2, 1.15, 0.8], [-0.2, 1.12, 0.5]], 0.05))
    for (let i = 0; i < 5; i++) m.put('glow', box(0.16, 0.05, 0.02, 0.004), [-0.9 + i * 0.45, 0.62, 1.12], [0, 0, 0], i % 2 ? 0.3 : 1)
  },
  // Tanks.
  (m) => {
    m.on('a').put('dark', box(2.4, 0.16, 1.5, 0.04), [0, 0.08, 0])
    for (const x of [-0.65, 0.65]) {
      m.put('paint', bar(0.52, 1.1, 0.5, 20, 0.08), [x, 0.68, 0]).put('steel', bar(0.54, 0.06, 0.54, 20), [x, 0.5, 0]).put('steel', bar(0.54, 0.06, 0.54, 20), [x, 0.95, 0]).put('dark', bar(0.12, 0.12, 0.1), [x, 1.28, 0])
      m.put('steel', hose([[x, 1.34, 0], [x, 1.45, 0.35], [x, 1.0, 0.66], [x, 0.1, 0.68]], 0.045))
    }
    m.put('steel', hose([[-0.65, 1.34, 0], [0, 1.55, 0], [0.65, 1.34, 0]], 0.045))
  },
  // Pipes going somewhere.
  (m) => {
    m.on('a')
    for (const [z, r] of [[-0.3, 0.12], [0.02, 0.16], [0.34, 0.09]]) {
      m.put('steel', bar(r, 3.2, r, 12), [0, 0.42, z], [0, 0, Math.PI / 2])
      for (const x of [-1.2, 0, 1.2]) m.put('dark', bar(r * 1.25, 0.08, r * 1.25, 12), [x, 0.42, z], [0, 0, Math.PI / 2])
    }
    for (const x of [-0.9, 0.9]) m.put('dark', box(0.12, 0.42, 1, 0.02), [x, 0.2, 0])
  },
  // Containers somebody's stacked.
  (m) => {
    m.on('a').put('paint', box(1.9, 0.75, 0.8, 0.04), [0, 0.38, -0.45]).put('trim', box(1.9, 0.75, 0.8, 0.04), [0.2, 0.38, 0.5], [0, 0.06, 0]).put('paint', box(1.9, 0.75, 0.8, 0.04), [0.1, 1.14, -0.35], [0, -0.1, 0], 0.7)
    for (let i = 0; i < 8; i++) m.put('dark', box(0.05, 0.6, 0.03, 0.008), [-0.8 + i * 0.23, 0.38, -0.03])
  },
]
const coats: Record<string, [number, number, number]> = {
  foundry: [0x7a5646, 0x8c3f24, 0xff8a3c], counting: [0x72806c, 0x59633f, 0xbfe08a], brig: [0x6b7780, 0x8a5026, 0xe8f0d8], liner: [0xa89878, 0x74592e, 0xffd9a0], land: [0x6f6650, 0x4a5f58, 0xffd9a0],
  marigold: [0x8c6a48, 0x743a28, 0xffa648], post: [0x62788a, 0x43605c, 0x9fd0e8], wreck: [0x5f4a40, 0x5c2c1c, 0xff6a38], machine: [0x4c5058, 0x3e3860, 0xb08cff],
}
export class Around extends T.Group {
  private look = ''
  private ground: T.Mesh
  constructor() {
    super()
    const mat = new T.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.9, metalness: 0 })
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, siteUniforms, { dirt: { value: dirt() } })
      shader.vertexShader = siteVertex(shader.vertexShader)
      shader.fragmentShader = siteFinish(siteLight(siteFragment(shader.fragmentShader)), true)
        .replace('#include <common>', '#include <common>\nuniform sampler2D dirt;')
        .replace('#include <map_fragment>', `float broad=texture2D(dirt,vSite.xz*.021).r, fine=texture2D(dirt,vSite.xz*.21).g, crack=abs(texture2D(dirt,vSite.xz*.09).b-.5);
float wet=smoothstep(.55,.62,broad);
// Poured slabs, unless it's a field.
vec2 slab=abs(fract(vSite.xz/3.)-.5);
float seam=smoothstep(.485,.495,max(slab.x,slab.y))*(1.-siteWild);
diffuseColor.rgb*=(.5+.9*fine)*(1.-.4*wet)*(1.-.55*seam)*(1.-.22*smoothstep(.02,.0,crack)*siteWild);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.92,.12,wet*(1.-siteWild*.6));')
    }
    mat.customProgramCacheKey = () => 'around'
    this.ground = new T.Mesh(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), mat)
    // Last of all, since most of it's behind something.
    this.ground.renderOrder = 2
    this.ground.receiveShadow = true
    this.add(this.ground)
  }
  show(look: string) {
    if (look === this.look) return
    this.look = look
    for (const o of [...this.children]) if (o instanceof T.InstancedMesh) o.removeFromParent(), o.geometry.dispose(), (o.material as T.Material).dispose(), o.dispose()
    const [paint, trim, glow] = coats[look] ?? coats.foundry, wild = look === 'land'
    ;(this.ground.material as T.MeshStandardMaterial).color.setHex(wild ? 0x6e6650 : 0x57524b)
    // The deck stands a little proud of whatever's round it, except where the deck's the ground.
    this.ground.position.y = wild ? -0.04 : -0.5
    if (wild) return
    const spots: T.Matrix4[][] = shapes.map(() => []), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0)
    for (let gx = -9; gx <= 9; gx++) for (let gz = -8; gz <= 8; gz++) {
      const n = gx * 31 + gz * 57, x = gx * 3.6 + (noise(n) - 0.5) * 0.7, z = gz * 3.4 + (noise(n + 3) - 0.5) * 0.7, out = Math.max(Math.abs(x) - fieldWidth / 2, Math.abs(z) - fieldHeight / 2)
      // Low by the edge, so nothing's ever in front of the fight, and taller further off.
      if (out < 1.75 || noise(n + 9) < 0.24) continue
      const tall = Math.min(3.4, (out < 5 ? 0.42 : 0.5 + (out - 5) * 0.16) * (0.75 + 0.6 * noise(n + 5)))
      spots[Math.floor(noise(n + 7) * shapes.length)].push(m.compose(new T.Vector3(x, this.ground.position.y - 0.02, z), q.setFromAxisAngle(up, (Math.floor(noise(n + 11) * 4) * Math.PI) / 2), new T.Vector3(1.05, tall, 1.05)).clone())
    }
    const { mat } = plating({ fill: { value: 0 }, outline: { value: 0 }, side: { value: new T.Color(0) } })
    shapes.forEach((build, i) => {
      const maker = new Maker({ paint, trim, glow })
      build(maker)
      const mesh = new T.InstancedMesh(maker.finish(still).geometry, mat, Math.max(1, spots[i].length))
      spots[i].forEach((at, k) => mesh.setMatrixAt(k, at))
      mesh.count = spots[i].length
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.add(mesh)
    })
  }
}
