import * as T from 'three'
import { siteFinish, siteFragment, siteLight, siteUniforms, siteVertex } from './deckLight.ts'
import { dirt } from './surfaces.ts'

// How a robot's made. Every part is cut here from bevelled plate, turned bar and bent pipe, then welded into one
// skinned mesh, so however many pieces it has it's one draw call, one download of nothing, and one shadow.
// Sizes are in tiles. A person's about one and a half of them tall.

export type P3 = [number, number, number]
type Face = { at: number[]; normal: number[]; edge: number[]; decal?: number[] }
export type Kind = 'paint' | 'trim' | 'steel' | 'dark' | 'rubber' | 'chrome' | 'glow' | 'cell' | 'hazard' | 'copper' | 'decal' | 'tread'
// Colour, roughness, metal, how easily the paint chips, how deep the panel lines go, and how much it shines by itself.
const stuff: Record<Kind, [number, number, number, number, number, number]> = {
  paint: [0x9d998c, 0.5, 0.12, 1, 1, 0], trim: [0x2c4a6b, 0.48, 0.15, 1, 1, 0], steel: [0x6f7378, 0.42, 0.85, 0.35, 0.8, 0], dark: [0x25272b, 0.5, 0.75, 0.5, 0.55, 0],
  rubber: [0x121214, 0.86, 0, 0, 0, 0], chrome: [0xc9ced4, 0.16, 1, 0, 0, 0], glow: [0xff3a1c, 0.3, 0, 0, 0, 1], cell: [0x58e0c8, 0.2, 0, 0, 0, 0.62],
  hazard: [0xd49a1a, 0.55, 0.1, 1, 0.3, 0], copper: [0xa8623a, 0.35, 0.95, 0, 0, 0], decal: [0x9d998c, 0.5, 0.12, 0.4, 0, 0], tread: [0x1d1d1f, 0.8, 0.3, 0, 0, 0],
}

// ---- Cutting ----
function fromExtrude(g: T.BufferGeometry, isEdge: (x: number, y: number, z: number) => boolean): Face {
  const f = g.index ? g.toNonIndexed() : g
  f.deleteAttribute('normal')
  f.computeVertexNormals()
  const at = Array.from(f.attributes.position.array), normal = Array.from(f.attributes.normal.array), edge: number[] = []
  for (let i = 0; i < normal.length; i += 3) edge.push(+isEdge(Math.abs(normal[i]), Math.abs(normal[i + 1]), Math.abs(normal[i + 2])))
  return { at, normal, edge }
}
const extrude = (points: [number, number][], deep: number, bevel: number) => {
  const b = Math.min(bevel, deep * 0.45)
  return new T.ExtrudeGeometry(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), { depth: deep - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, b - deep / 2)
}
// A block with its corners taken off. `top` narrows it, across and front to back, and `slide` pushes the top forward.
export function box(w: number, h: number, d: number, bevel = 0.02, top: [number, number] = [1, 1], slide = 0): Face {
  const b = Math.min(bevel, w * 0.4, h * 0.4), x = w / 2, y = h / 2
  const g = extrude([[-x + b, -y], [x - b, -y], [x, -y + b], [x, y - b], [x - b, y], [-x + b, y], [-x, y - b], [-x, -y + b]], d, b), at = g.attributes.position
  for (let i = 0; i < at.count; i++) {
    const k = at.getY(i) / h + 0.5
    at.setXYZ(i, at.getX(i) * (1 + (top[0] - 1) * k), at.getY(i), at.getZ(i) * (1 + (top[1] - 1) * k) + slide * k)
  }
  return fromExtrude(g, (a, c, e) => Math.max(a, c, e) < 0.9)
}
// A plate drawn from the side, as [forward, up], and as thick as it is across.
export const side = (points: [number, number][], thick: number, bevel = 0.018): Face =>
  fromExtrude(extrude(points, thick, bevel).applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), new T.Vector3(-1, 0, 0))), (a) => a > 0.15 && a < 0.95)
// And one drawn from the front, as [across, up].
export const front = (points: [number, number][], thick: number, bevel = 0.018): Face => fromExtrude(extrude(points, thick, bevel), (_, __, c) => c > 0.15 && c < 0.95)
// Anything turned on a lathe, from a list of [radius, height].
export function turned(line: [number, number][], n = 14): Face {
  const f: Face = { at: [], normal: [], edge: [] }
  for (let i = 1; i < line.length; i++) {
    const [r0, y0] = line[i - 1], [r1, y1] = line[i], long = Math.hypot(r1 - r0, y1 - y0)
    if (!long) continue
    const out = (y1 - y0) / long, up = (r0 - r1) / long, edge = +(Math.abs(out) > 0.3 && Math.abs(up) > 0.3 && long < 0.06)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2
      const put = (r: number, y: number, t: number) => (f.at.push(Math.sin(t) * r, y, Math.cos(t) * r), f.normal.push(Math.sin(t) * out, up, Math.cos(t) * out), f.edge.push(edge))
      if (r0 > 1e-5) put(r0, y0, a), put(r0, y0, b), put(r1, y1, b)
      if (r1 > 1e-5) put(r0, y0, a), put(r1, y1, b), put(r1, y1, a)
    }
  }
  return f
}
export const bar = (r: number, h: number, r2 = r, n = 14, bevel = 0.012): Face => {
  const b = Math.min(bevel, r * 0.4, r2 * 0.4, h * 0.3)
  return turned([[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r2, h / 2 - b], [r2 - b, h / 2], [0, h / 2]], n)
}
// Hollow at the +y end, for barrels, nozzles and lens hoods.
export const cup = (r: number, h: number, wall = 0.02, deep = h * 0.6, r2 = r, n = 14): Face =>
  turned([[0, -h / 2], [r - 0.008, -h / 2], [r, -h / 2 + 0.008], [r2, h / 2 - 0.006], [r2 - 0.006, h / 2], [r2 - wall, h / 2], [r2 - wall, h / 2 - deep], [0, h / 2 - deep]], n)
export const ball = (r: number, flat = 1, n = 16, from = -1, to = 1): Face => {
  const line: [number, number][] = [], steps = Math.max(4, Math.round((n / 2) * ((to - from) / 2)))
  for (let i = 0; i <= steps; i++) {
    const a = (Math.asin(from) + (Math.asin(to) - Math.asin(from)) * (i / steps))
    line.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * flat])
  }
  const f = turned(line, n)
  for (let i = 0; i < f.at.length; i += 3) {
    const v = new T.Vector3(f.at[i], f.at[i + 1] / flat ** 2, f.at[i + 2]).normalize()
    f.normal[i] = v.x, f.normal[i + 1] = v.y, f.normal[i + 2] = v.z
    f.edge[i / 3] = 0
  }
  return f
}
export function hose(points: P3[], r: number, n = 7): Face {
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), points.length * 4, r, n).toNonIndexed()
  return { at: Array.from(g.attributes.position.array), normal: Array.from(g.attributes.normal.array), edge: new Array(g.attributes.position.count).fill(0) }
}
// Which picture on the sheet of markings, in quarters across and quarters down.
export function mark(w: number, h: number, sheet: [number, number, number, number]): Face {
  const x = w / 2, y = h / 2, [u, v, us, vs] = sheet, c: P3[] = [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, -y, 0], [x, y, 0], [-x, y, 0]]
  return { at: c.flat(), normal: c.flatMap(() => [0, 0, 1]), edge: c.map(() => 0), decal: c.flatMap(([a, b]) => [(u + (a / w + 0.5) * us) / 4, 1 - (v + (0.5 - b / h) * vs) / 4]) }
}

// ---- Two pictures everything shares ----
// Panel lines, rivets and hatches as a normal map, with how deep in a groove each dot is kept in the alpha.
let panels: T.DataTexture | undefined, marks: T.CanvasTexture | undefined
function panelling() {
  if (panels) return panels
  const n = 512, high = new Float32Array(n * n).fill(1)
  let seed = 77
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), at = (x: number, y: number) => ((y + n) % n) * n + ((x + n) % n)
  const cut = (x: number, y: number, w: number, h: number, to: number) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) high[at(x + i, y + j)] = Math.min(high[at(x + i, y + j)], to)
  }
  const rivet = (x: number, y: number) => {
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const d = Math.hypot(i, j)
      if (d < 5.2) high[at(x + i, y + j)] = d > 3.8 ? 0.55 : 1 + 0.4 * Math.sqrt(Math.max(0, 1 - (d / 4) ** 2))
    }
  }
  const split = (x: number, y: number, w: number, h: number, left: number) => {
    if (left && (w > 90 || h > 90)) {
      const k = 0.3 + 0.4 * next()
      if (w > h) split(x, y, Math.round(w * k), h, left - 1), split(x + Math.round(w * k), y, w - Math.round(w * k), h, left - 1)
      else split(x, y, w, Math.round(h * k), left - 1), split(x, y + Math.round(h * k), w, h - Math.round(h * k), left - 1)
      return
    }
    cut(x, y, w, 4, 0.1)
    cut(x, y, 4, h, 0.1)
    const what = next()
    if (what < 0.45 && w > 40 && h > 40) for (const [a, b] of [[14, 14], [w - 11, 14], [14, h - 11], [w - 11, h - 11]]) rivet(x + a, y + b)
    else if (what < 0.62 && w > 50 && h > 50) for (let i = 0; i < 4; i++) cut(x + 16, y + 16 + i * 9, Math.min(56, w - 32), 5, 0.25)
    else if (what < 0.78 && w > 56 && h > 56) {
      const [a, b, c, d] = [x + 16, y + 16, w - 32, h - 32]
      cut(a, b, c, 3, 0.35), cut(a, b + d - 3, c, 3, 0.35), cut(a, b, 3, d, 0.35), cut(a + c - 3, b, 3, d, 0.35)
    }
  }
  split(0, 0, n, n, 5)
  const out = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (high[at(x - 1, y)] - high[at(x + 1, y)]) * 1.1, dy = (high[at(x, y - 1)] - high[at(x, y + 1)]) * 1.1, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4
    out[i] = 127.5 + (127.5 * dx) / l
    out[i + 1] = 127.5 + (127.5 * dy) / l
    out[i + 2] = 127.5 + 127.5 / l
    out[i + 3] = 255 * Math.max(0, Math.min(1, 1 - high[at(x, y)]))
  }
  panels = new T.DataTexture(out, n, n)
  panels.wrapS = panels.wrapT = T.RepeatWrapping
  panels.magFilter = T.LinearFilter
  panels.minFilter = T.LinearMipmapLinearFilter
  panels.generateMipmaps = true
  panels.anisotropy = 4
  panels.needsUpdate = true
  return panels
}
// The Concord's stencils. The ring with a bar through it is theirs, and so are the numbers.
function markings() {
  if (marks) return marks
  const c = document.createElement('canvas'), n = 512, q = n / 4
  c.width = c.height = n
  const g = c.getContext('2d')!
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const word = (text: string, x: number, y: number, size: number, color: string) => ((g.fillStyle = color), (g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`), g.fillText(text, x * q, y * q))
  // Row one: the badge, then unit numbers.
  g.strokeStyle = '#16283c'
  g.lineWidth = 13
  g.beginPath()
  g.arc(q / 2, q / 2, q * 0.34, 0, 7)
  g.stroke()
  g.fillStyle = '#16283c'
  g.fillRect(q * 0.08, q * 0.44, q * 0.84, q * 0.12)
  ;['07', '19', '44'].forEach((s, i) => word(s, i + 1.5, 0.53, 112, '#16283c'))
  // Row two: warnings.
  g.save()
  g.beginPath()
  g.rect(0, q + 34, q * 2, 60)
  g.clip()
  for (let i = -2; i < 12; i++) {
    g.fillStyle = '#d9a21c'
    g.beginPath()
    g.moveTo(i * 44, q + 94), g.lineTo(i * 44 + 22, q + 94), g.lineTo(i * 44 + 62, q + 34), g.lineTo(i * 44 + 40, q + 34)
    g.fill()
  }
  g.restore()
  word('KEEP CLEAR', 3, 1.3, 40, '#8c1f14')
  word('MIND ABOARD', 3, 1.68, 36, '#8c1f14')
  // Rows three and four: small print, and the same numbers in white for dark paint.
  ;['LOT 9 · RECLAIMED', 'DO NOT WAKE', 'SERVICE HERE'].forEach((s, i) => word(s, 1, 2.2 + i * 0.28, 26, '#16283c'))
  ;['07', '19'].forEach((s, i) => word(s, i + 2.5, 2.53, 112, '#d8d2c4'))
  g.strokeStyle = '#d8d2c4'
  g.beginPath()
  g.arc(q / 2, q * 3.5, q * 0.34, 0, 7)
  g.stroke()
  g.fillStyle = '#d8d2c4'
  g.fillRect(q * 0.08, q * 3.44, q * 0.84, q * 0.12)
  marks = new T.CanvasTexture(c)
  marks.colorSpace = T.SRGBColorSpace
  marks.anisotropy = 4
  return marks
}

// ---- Welding ----
export type Blueprint = { geometry: T.BufferGeometry; names: string[] }
export class Maker {
  readonly names: string[] = []
  // Stretches whatever's put on next, so one set of parts can be cut for somebody bigger.
  size: P3 = [1, 1, 1]
  private now = 0
  private at: number[] = []
  private normal: number[] = []
  private uv: number[] = []
  private decal: number[] = []
  private color: number[] = []
  private surf: number[] = []
  private more: number[] = []
  private bone: number[] = []
  private count = 0
  constructor(private coats: Partial<Record<Kind, number>> = {}) {}
  on(name: string) {
    this.now = this.names.indexOf(name)
    if (this.now < 0) this.now = this.names.push(name) - 1
    return this
  }
  put(kind: Kind, f: Face, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0], tint = 1) {
    const m = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn, 'YXZ')), new T.Vector3(1, 1, 1))
    const [hex, rough, metal, wear, detail, glow] = stuff[kind], c = new T.Color(this.coats[kind] ?? (kind === 'decal' ? this.coats.paint : undefined) ?? hex).multiplyScalar(tint), p = new T.Vector3(), q = new T.Vector3(), size = new T.Vector3(...this.size)
    // Each part's cut from its own bit of plate.
    const ou = ((this.count * 0.37) % 1) * 3, ov = ((this.count++ * 0.61) % 1) * 3
    for (let i = 0; i < f.at.length; i += 9) {
      // The whole face lies on whichever way it's facing.
      const n = new T.Vector3(f.normal[i] + f.normal[i + 3] + f.normal[i + 6], f.normal[i + 1] + f.normal[i + 4] + f.normal[i + 7], f.normal[i + 2] + f.normal[i + 5] + f.normal[i + 8]), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z)
      for (let k = i; k < i + 9; k += 3) {
        const [x, y, z] = [f.at[k], f.at[k + 1], f.at[k + 2]]
        const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y]
        p.set(x, y, z).applyMatrix4(m).multiply(size)
        q.set(f.normal[k], f.normal[k + 1], f.normal[k + 2]).transformDirection(m).divide(size).normalize()
        this.at.push(p.x, p.y, p.z)
        this.normal.push(q.x, q.y, q.z)
        this.uv.push(u * 0.85 + ou, v * 0.85 + ov)
        this.decal.push(...(f.decal ? f.decal.slice((k / 3) * 2, (k / 3) * 2 + 2) : [-1, -1]))
        this.color.push(c.r, c.g, c.b)
        this.surf.push(rough, metal, wear * (0.35 + 0.65 * f.edge[k / 3]), detail)
        this.more.push(glow, 1, kind === 'tread' ? 1 : 0)
        this.bone.push(this.now)
      }
    }
    return this
  }
  // `where` says how each bone sits when the thing's standing still, so the dark between its parts can be worked out.
  finish(where: (name: string) => T.Matrix4): Blueprint {
    const n = this.at.length / 3, at = new Float32Array(this.at), stand = new Float32Array(n * 3), way = new Float32Array(n * 3), v = new T.Vector3(), frames = this.names.map(where)
    for (let i = 0; i < n; i++) {
      v.fromArray(this.at, i * 3).applyMatrix4(frames[this.bone[i]]).toArray(stand, i * 3)
      v.fromArray(this.normal, i * 3).transformDirection(frames[this.bone[i]]).toArray(way, i * 3)
    }
    shade(stand, way, this.more)
    const g = new T.BufferGeometry(), put = (name: string, list: ArrayLike<number>, size: number) => g.setAttribute(name, new T.BufferAttribute(list instanceof Float32Array ? list : new Float32Array(list), size))
    put('position', at, 3), put('normal', this.normal, 3), put('uv', this.uv, 2), put('decalAt', this.decal, 2), put('paint', this.color, 3), put('surf', this.surf, 4), put('more', this.more, 3)
    const skin = new Uint8Array(n * 4), weight = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) (skin[i * 4] = this.bone[i]), (weight[i * 4] = 255)
    g.setAttribute('skinIndex', new T.BufferAttribute(skin, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4, true))
    return { geometry: g, names: this.names }
  }
}
// How closed-in each corner is: fill a box of cells with the thing, then look out from each corner and see how much of it's in the way.
function shade(at: Float32Array, way: Float32Array, more: number[]) {
  const size = 0.045, full = new Set<number>(), key = (x: number, y: number, z: number) => (Math.floor(x / size) + 100) * 65536 + (Math.floor(y / size) + 100) * 256 + Math.floor(z / size) + 100
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for (let i = 0; i < at.length; i += 9) {
    a.fromArray(at, i), b.fromArray(at, i + 3).sub(a), c.fromArray(at, i + 6).sub(a)
    const n = Math.max(1, Math.ceil(Math.max(b.length(), c.length()) / size))
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) full.add(key(a.x + (b.x * j + c.x * k) / n, a.y + (b.y * j + c.y * k) / n, a.z + (b.z * j + c.z * k) / n))
  }
  const rays = Array.from({ length: 14 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 14, r = Math.sqrt(1 - y * y), t = i * 2.39996; return new T.Vector3(Math.cos(t) * r, y, Math.sin(t) * r) })
  const known = new Map<string, number>()
  for (let i = 0; i < at.length; i += 3) {
    const [x, y, z, nx, ny, nz] = [at[i], at[i + 1], at[i + 2], way[i], way[i + 1], way[i + 2]], id = [x, y, z, nx, ny, nz].map((v) => Math.round(v * 60)).join()
    let open = known.get(id)
    if (open === undefined) {
      let sum = 0, all = 0
      for (const r of rays) {
        const facing = r.x * nx + r.y * ny + r.z * nz
        if (facing < 0.15) continue
        all += facing
        let clear = 1
        for (let s = 1; s < 6; s++) {
          const d = 0.03 + s * 0.055
          if (full.has(key(x + nx * 0.05 + r.x * d, y + ny * 0.05 + r.y * d, z + nz * 0.05 + r.z * d))) { clear = (s - 1) / 6; break }
        }
        sum += facing * clear
      }
      known.set(id, (open = all ? sum / all : 1))
    }
    more[i + 1] = open
  }
}

// ---- What it looks like ----
export type Look = { power: { value: number }; roll: { value: number }; heatOf: { value: number } }
export function plating(share: { fill: { value: number }; outline: { value: number }; side: { value: T.Color } }) {
  const look: Look = { power: { value: 1 }, roll: { value: 0 }, heatOf: { value: 0 } }
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, normalMap: panelling(), envMapIntensity: 1.15 })
  mat.normalScale.set(0.9, 0.9)
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, siteUniforms, share, look, { dirt: { value: dirt() }, marks: { value: markings() } })
    shader.vertexShader = siteVertex(shader.vertexShader)
      .replace('#include <common>', '#include <common>\nattribute vec3 paint, more;\nattribute vec4 surf;\nattribute vec2 decalAt;\nvarying vec3 vPaint, vMore;\nvarying vec4 vSurf;\nvarying vec2 vPlate, vDecal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint=paint; vMore=more; vSurf=surf; vPlate=uv; vDecal=decalAt;')
    shader.fragmentShader = siteFinish(siteLight(siteFragment(shader.fragmentShader)))
      .replace('#include <common>', `#include <common>
uniform sampler2D dirt, marks;
uniform float power, roll, heatOf, fill, outline;
uniform vec3 side;
varying vec3 vPaint, vMore;
varying vec4 vSurf;
varying vec2 vPlate, vDecal;`)
      .replace('#include <map_fragment>', `vec4 grit=texture2D(dirt,vPlate*.31);
float fine=texture2D(dirt,vPlate*1.7).g, groove=texture2D(normalMap,vPlate).a*vSurf.w;
vec3 coat=vPaint;
if(vDecal.x>=0.){ vec4 m=texture2D(marks,vDecal); coat=mix(coat,m.rgb,m.a*smoothstep(.28,.42,fine)); }
// Paint goes first where it catches on things, and a bit in the middle of nowhere.
float chip=smoothstep(.62,.7,vSurf.z*.5+fine*.34+grit.r*.24)*step(.3,vSurf.z);
coat=mix(coat,vec3(.23,.225,.22),chip);
// Oil and soot settle where nobody can get a rag in.
float shut=1.-vMore.y;
float filth=clamp(shut*.75+smoothstep(.48,.75,grit.r)*.42+smoothstep(.42,.0,vSite.y)*.38*grit.b,0.,1.)*(1.-vMore.x);
coat*=mix(vec3(1.),vec3(.3,.26,.22),filth);
coat*=1.-groove*.58;
coat*=.86+.28*fine;
float link=vMore.z*smoothstep(.3,.42,abs(fract((vPlate.x+vPlate.y)*4.+roll)-.5));
coat=mix(coat,vec3(.13,.125,.12),link);
diffuseColor.rgb=coat;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vSurf.x,.34,chip)+filth*.3+(fine-.5)*.28+groove*.2,.12,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(mix(vSurf.y,.9,chip)*(1.-filth*.75),0.,1.);')
      .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace(/mapN\.xy \*= normalScale;/g, 'mapN.xy *= normalScale*vSurf.w;'))
      .replace('#include <emissivemap_fragment>', `float look=clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.);
totalEmissiveRadiance+=vPaint*vMore.x*power*(2.2+3.2*look*look);
// A little help to stand out from the floor, and a thin edge in their colour.
totalEmissiveRadiance+=diffuseColor.rgb*(1.-vMore.x)*fill*.5*(.5+.5*vMore.y);
totalEmissiveRadiance+=side*outline*.5*pow(1.-look,4.);
totalEmissiveRadiance+=vec3(1.,.22,.04)*heatOf*groove*2.;`)
      .replace('#include <aomap_fragment>', `float seams=mix(.3,1.,vMore.y);
reflectedLight.indirectDiffuse*=seams;
reflectedLight.indirectSpecular*=seams*seams;
reflectedLight.directDiffuse*=mix(.62,1.,vMore.y);
#include <aomap_fragment>`)
  }
  mat.customProgramCacheKey = () => 'mech'
  return { mat, look }
}
