// Makes Ostra from nothing: `npm run planet`. No outside map data, just the list of regions below and some noise.
// Writes public/planet/ground.webp (the painted surface), public/planet/lands.webp (which region, and how far to
// the nearest border and coast) and src/map/ostra.json (where labels go and which regions share a land border).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { places } from '../src/rules/world.ts'

const W = Number(process.env.SIZE ?? 4096), H = W / 2
const rad = Math.PI / 180
// Each region is one or more round patches: longitude, latitude, radius in degrees.
// Then what it's like: how rugged, how wet, how much warmer than its latitude, and how broken up.
const lands = {
  longshelf: { at: [[142, 49, 15], [160, 38, 13], [172, 23, 9]], rough: 0.35, wet: 0.5, warm: 0 },
  sovereign: { at: [[92, 50, 12], [106, 38, 14], [90, 30, 8]], rough: 0.3, wet: 0.6, warm: 0 },
  shallows: { at: [[126, 13, 12], [142, 6, 11], [152, -4, 9]], rough: 0.15, wet: 0.75, warm: 0, bits: 0.75 },
  cairns: { at: [[116, -20, 11], [121, -36, 11], [116, -52, 10]], rough: 1.25, wet: 0.35, warm: -0.12 },
  greenwater: { at: [[84, -17, 15], [98, -28, 11], [92, -41, 10]], rough: 0.25, wet: 1, warm: 0.05 },
  assembly: { at: [[20, 48, 13], [36, 40, 10], [46, 28, 8]], rough: 0.4, wet: 0.65, warm: 0 },
  rime: { at: [[-14, 67, 12], [14, 70, 11], [44, 66, 9]], rough: 0.7, wet: 0.5, warm: -0.2 },
  tollmarch: { at: [[-18, 45, 12], [-6, 34, 9]], rough: 0.6, wet: 0.5, warm: 0 },
  ironreach: { at: [[-52, 55, 15], [-46, 40, 11]], rough: 0.55, wet: 0.35, warm: -0.03 },
  whitequarter: { at: [[-122, 62, 15], [-150, 58, 12], [-168, 49, 9]], rough: 0.5, wet: 0.5, warm: -0.22 },
  windlands: { at: [[-90, 42, 15], [-76, 30, 10], [-106, 33, 9]], rough: 0.15, wet: 0.3, warm: 0 },
  saltgate: { at: [[-56, 14, 12], [-42, 21, 12], [-46, 2, 10]], rough: 0.4, wet: 0.15, warm: 0.05 },
  glassdesert: { at: [[-4, 14, 13], [14, 18, 13], [22, 6, 8]], rough: 0.2, wet: 0, warm: 0.15 },
  amber: { at: [[30, -10, 11], [42, -20, 11]], rough: 0.25, wet: 0.7, warm: 0.05 },
  southhollow: { at: [[-14, -14, 12], [-8, -30, 13], [-22, -44, 8]], rough: 0.65, wet: 0.45, warm: 0 },
  terraces: { at: [[-94, 4, 12], [-84, -10, 12], [-76, -24, 9]], rough: 0.9, wet: 0.7, warm: 0 },
  meridian: { at: [[-138, 22, 12], [-128, 10, 12], [-148, 5, 11]], rough: 0.35, wet: 0.5, warm: 0 },
  scatter: { at: [[-116, -35, 14], [-98, -45, 10], [-136, -28, 9]], rough: 0.6, wet: 0.7, warm: 0, bits: 0.8 },
}
const ids = Object.keys(lands), N = ids.length
const mix = (a, b, t) => a + (b - a) * t
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const step = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v))
const onBall = (lon, lat) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]

// Gradient noise on a shuffled table.
const table = (() => {
  let s = 77123
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32), t = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i; i--) { const j = Math.floor(rnd() * (i + 1)); [t[i], t[j]] = [t[j], t[i]] }
  return Uint8Array.from({ length: 1024 }, (_, i) => t[i & 255])
})()
const gx = new Float64Array(256), gy = new Float64Array(256), gz = new Float64Array(256)
for (let i = 0; i < 256; i++) { const y = 1 - (2 * i + 1) / 256, r = Math.sqrt(1 - y * y), a = i * 2.399963; gx[i] = r * Math.cos(a); gy[i] = y; gz[i] = r * Math.sin(a) }
function noise(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z)
  x -= fx; y -= fy; z -= fz
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10)
  const X = fx & 255, Y = fy & 255, Z = fz & 255
  const a = table[X] + Y, b = table[X + 1] + Y, aa = table[a] + Z, ab = table[a + 1] + Z, ba = table[b] + Z, bb = table[b + 1] + Z
  const g = (h, dx, dy, dz) => gx[h] * dx + gy[h] * dy + gz[h] * dz
  const near = mix(mix(g(table[aa], x, y, z), g(table[ba], x - 1, y, z), u), mix(g(table[ab], x, y - 1, z), g(table[bb], x - 1, y - 1, z), u), v)
  const far = mix(mix(g(table[aa + 1], x, y, z - 1), g(table[ba + 1], x - 1, y, z - 1), u), mix(g(table[ab + 1], x, y - 1, z - 1), g(table[bb + 1], x - 1, y - 1, z - 1), u), v)
  return mix(near, far, w) * 1.5
}
function layers(x, y, z, scale, count, off) {
  let sum = 0, amp = 1, all = 0
  for (let i = 0; i < count; i++) { sum += amp * noise(x * scale + off + i * 7.3, y * scale - off, z * scale + off * 0.5); all += amp; amp *= 0.52; scale *= 2.03 }
  return sum / all
}
function ridges(x, y, z, scale, count, off) {
  let sum = 0, amp = 1, all = 0, hold = 1
  for (let i = 0; i < count; i++) { let n = 1 - Math.abs(noise(x * scale + off, y * scale + off + i * 3.1, z * scale - off)) * 1.6; n = Math.max(0, n) ** 2 * hold; hold = clamp(n * 1.8); sum += n * amp; all += amp; amp *= 0.5; scale *= 2.1 }
  return sum / all
}

// ---- One strip of the planet ----
const patches = ids.flatMap((id, i) => lands[id].at.map(([lon, lat, r]) => ({ i, at: onBall(lon * rad, lat * rad), r: r * rad })))
const friend = ids.map((a) => ids.map((b) => places[a].near.includes(b)))
function strip(from, to) {
  const n = (to - from) * W, out = { id: new Uint8Array(n), edge: new Float32Array(n), shore: new Float32Array(n), high: new Float32Array(n), wet: new Float32Array(n), warm: new Float32Array(n) }
  const s = new Float64Array(N)
  for (let row = from, k = 0; row < to; row++) {
    const lat = Math.PI / 2 - ((row + 0.5) / H) * Math.PI
    for (let col = 0; col < W; col++, k++) {
      const [x, y, z] = onBall(((col + 0.5) / W) * 2 * Math.PI - Math.PI, lat)
      const bend = 0.3, fine = 0.035
      const qx = x + bend * layers(x, y, z, 2.1, 3, 11) + fine * layers(x, y, z, 13, 3, 14), qy = y + bend * layers(x, y, z, 2.1, 3, 23) + fine * layers(x, y, z, 13, 3, 25), qz = z + bend * layers(x, y, z, 2.1, 3, 37) + fine * layers(x, y, z, 13, 3, 36)
      s.fill(9)
      for (const p of patches) { const d = Math.hypot(qx - p.at[0], qy - p.at[1], qz - p.at[2]) / p.r; if (d < s[p.i]) s[p.i] = d }
      let a = 0, b = 1
      for (let i = 1; i < N; i++) if (s[i] < s[a]) (b = a), (a = i); else if (i !== a && (b === a || s[i] < s[b])) b = i
      const gap = s[b] - s[a]
      let rough = 0, wet = 0, warm = 0, bits = 0, all = 0
      for (let i = 0; i < N; i++) { const w = Math.exp((s[a] - s[i]) * 6); if (w < 0.01) continue; const l = lands[ids[i]]; all += w; rough += w * l.rough; wet += w * l.wet; warm += w * l.warm; bits += w * (l.bits ?? 0) }
      rough /= all; wet /= all; warm /= all; bits /= all
      const big = layers(x, y, z, 3.1, 7, 51), small = layers(x, y, z, 8.5, 6, 67)
      let land = 1.12 - s[a] + big * 1.05 + small * mix(0.28, 1.3, bits) - bits * 0.42
      // Regions that aren't neighbours always have water between them.
      if (!friend[a][b]) land -= 1.9 * (1 - step(0, 0.42, gap))
      // Nobody lives at the poles.
      land -= step(0.965, 0.99, Math.abs(y)) * 2
      const inland = clamp(land * 1.6), chain = ridges(x, y, z, 4.3, 7, 81), hill = layers(x, y, z, 16, 6, 95)
      out.id[k] = a; out.edge[k] = gap; out.shore[k] = land
      out.high[k] = land > 0 ? 0.02 + inland * (0.1 + 0.95 * rough * chain * (0.55 + 0.6 * step(-0.35, 0.4, layers(x, y, z, 2.4, 2, 71)))) + inland * hill * (0.05 + 0.09 * rough) : Math.max(-1, land * 0.8 + hill * 0.05)
      out.wet[k] = clamp(wet + layers(x, y, z, 5.5, 5, 103) * 0.75); out.warm[k] = Math.cos(lat) ** 0.9 + warm + layers(x, y, z, 6, 4, 119) * 0.12
    }
  }
  return out
}
if (!isMainThread) {
  const out = strip(...workerData)
  parentPort.postMessage(out, Object.values(out).map((v) => v.buffer))
} else await make()

async function make() {
  const { default: sharp } = await import('sharp')
  const jobs = Math.max(4, availableParallelism() * 4), field = { id: new Uint8Array(W * H), edge: new Float32Array(W * H), shore: new Float32Array(W * H), high: new Float32Array(W * H), wet: new Float32Array(W * H), warm: new Float32Array(W * H) }
  let next = 0
  const run = async () => {
    while (next < jobs) {
      const j = next++, from = Math.round((j * H) / jobs), to = Math.round(((j + 1) * H) / jobs)
      const got = await new Promise((yes, no) => new Worker(new URL(import.meta.url), { workerData: [from, to] }).on('message', yes).on('error', no))
      for (const k in field) field[k].set(got[k], from * W)
    }
  }
  await Promise.all(Array.from({ length: availableParallelism() }, run))
  const { id, edge, shore, high, wet, warm } = field

  // ---- Water finds its way down ----
  const w = W / 2, h = H / 2, cells = w * h, ground = new Float32Array(cells), order = new Int32Array(cells), down = new Int32Array(cells).fill(-1), seen = new Uint8Array(cells), flow = new Float32Array(cells)
  for (let i = 0; i < cells; i++) { const x = (i % w) * 2, y = Math.floor(i / w) * 2; ground[i] = high[y * W + x] }
  const heap = [], level = new Float32Array(cells)
  const push = (i) => { let k = heap.push(i) - 1; while (k) { const p = (k - 1) >> 1; if (level[heap[p]] <= level[i]) break; heap[k] = heap[p]; k = p } heap[k] = i }
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && level[heap[c + 1]] < level[heap[c]]) c++; if (level[heap[c]] >= level[last]) break; heap[k] = heap[c]; k = c } heap[k] = last } return top }
  const round = (i) => { const x = i % w, y = i - x, l = y + ((x + w - 1) % w), r = y + ((x + 1) % w), o = [l, r]; if (y) o.push(i - w, l - w, r - w); if (y < cells - w) o.push(i + w, l + w, r + w); return o }
  for (let i = 0; i < cells; i++) if (ground[i] <= 0) { seen[i] = 1; if (round(i).some((j) => ground[j] > 0)) { level[i] = 0; push(i) } }
  let count = 0
  while (heap.length) {
    const i = pop()
    if (ground[i] > 0) order[count++] = i
    for (const j of round(i)) if (!seen[j]) { seen[j] = 1; down[j] = i; level[j] = Math.max(ground[j], level[i] + 1e-5); push(j) }
  }
  for (let k = count - 1; k >= 0; k--) { const i = order[k], x = (i % w) * 2, y = Math.floor(i / w) * 2; flow[i] += Math.sin(((y + 1) / H) * Math.PI) * (0.15 + wet[y * W + x]); flow[down[i]] += flow[i] }
  // Big rivers get drawn; everything else just cuts valleys.
  const scale = 2048 / w, cut = new Float32Array(cells), river = new Float32Array(cells)
  for (let i = 0; i < cells; i++) if (ground[i] > 0) { const f = flow[i] * scale * scale; cut[i] = Math.log2(1 + f) * 0.0085; river[i] = step(420, 2600, f) }
  const soft = (src, times) => { for (let t = 0; t < times; t++) { const o = new Float32Array(cells); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = y * w + ((x + w - 1) % w), r = y * w + ((x + 1) % w), u = y ? i - w : i, d = y < h - 1 ? i + w : i; o[i] = src[i] * 0.4 + (src[l] + src[r] + src[u] + src[d]) * 0.15 } src = o } return src }
  const valley = soft(cut, 2), stream = soft(river, 1)
  const half = (f, x, y) => { x = x / 2 - 0.25; y = clamp(y / 2 - 0.25, 0, h - 1.001); const x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, p = (x0 + w) % w, q = (x0 + 1) % w; return mix(mix(f[y0 * w + p], f[y0 * w + q], a), mix(f[y0 * w + w + p], f[y0 * w + w + q], a), b) }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (high[i] > 0) high[i] = Math.max(0.004, high[i] - half(valley, x, y) * clamp(high[i] * 5)) }

  // ---- Paint ----
  const paint = Buffer.alloc(W * H * 3), chart = Buffer.alloc(cells * 3)
  const hex = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16) / 255)
  const C = Object.fromEntries(Object.entries({ abyss: '#0b1f2b', deep: '#123243', shelf: '#2b6470', shoal: '#4f8f8f', snow: '#e8eceb', tundra: '#8b9088', heath: '#8d8a66', plain: '#a89f6c', wood: '#4c6045', jungle: '#2f5140', sand: '#cdb887', glass: '#ded6bd', rock: '#7d7467', high: '#a39c92', stream: '#2c5f6b' }).map(([k, v]) => [k, hex(v)]))
  const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
  const rowUp = (y) => Math.max(0, y - 1) * W, rowDown = (y) => Math.min(H - 1, y + 1) * W, cellRad = Math.PI / H
  const slopeOf = (f, x, y, sin) => { const l = y * W + ((x + W - 1) % W), r = y * W + ((x + 1) % W); return [(f[r] - f[l]) / (2 * cellRad * Math.max(0.05, sin)), (f[rowUp(y) + x] - f[rowDown(y) + x]) / (2 * cellRad)] }
  const most = 4 * rad, code = (v) => Math.round(clamp(v) * 255), touch = new Map(), deepest = ids.map(() => ({ d: -1, i: 0 }))
  const border = new Float32Array(W * H), coast = new Float32Array(W * H)
  for (let y = 0; y < H; y++) {
    const lat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI, sin = Math.cos(lat)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, t = high[i], [e, n] = slopeOf(high, x, y, sin), damp = Math.min(1, sin * 6)
      let c, light
      if (shore[i] > 0) {
        const cold = warm[i] - t * 0.55, m = wet[i]
        c = blend(C.plain, C.wood, step(0.35, 0.8, m))
        c = blend(c, C.jungle, step(0.72, 0.95, cold) * step(0.55, 0.9, m))
        c = blend(c, C.sand, step(0.62, 0.85, cold) * (1 - step(0.18, 0.42, m)))
        c = blend(c, C.glass, step(0.95, 1.1, cold) * (1 - step(0.03, 0.2, m)))
        c = blend(c, C.heath, 1 - step(0.55, 0.72, cold))
        c = blend(c, C.tundra, 1 - step(0.4, 0.54, cold))
        c = blend(c, C.rock, step(0.24, 0.42, t) * 0.75); c = blend(c, C.high, step(0.4, 0.62, t) * 0.8)
        c = blend(c, C.snow, clamp(1 - step(0.13, 0.3, cold)) * 0.95)
        c = blend(c, C.stream, half(stream, x, y) * 0.85 * step(0.2, 0.34, cold))
        // Lit from the north-west, the way printed relief is.
        light = 0.42 + 0.82 * shade(e, n, damp)
      } else {
        c = blend(C.shoal, C.shelf, step(0, 0.09, -t)); c = blend(c, C.deep, step(0.06, 0.3, -t)); c = blend(c, C.abyss, step(0.3, 0.8, -t))
        // Pack ice towards the poles.
        const ice = 1 - step(0.2, 0.27, warm[i] + (layersAt(x, y, sin, lat)) * 0.05)
        c = blend(c, C.snow, ice * 0.88)
        light = 0.75 + 0.35 * shade(e * 0.6, n * 0.6, damp)
      }
      for (let k = 0; k < 3; k++) paint[i * 3 + k] = code(c[k] * light)
      // How far to the border and the coast, from how steeply each one falls away.
      const [ge, gn] = slopeOf(edge, x, y, sin), [se, sn] = slopeOf(shore, x, y, sin), off = Math.min(most, edge[i] / Math.max(0.3, Math.hypot(ge, gn))), sea = clamp(shore[i] / Math.max(0.6, Math.hypot(se, sn)), -most, most)
      border[i] = off; coast[i] = sea
      if (shore[i] > 0) {
        const r = y * W + ((x + 1) % W), d = rowDown(y) + x
        for (const j of [r, d]) if (shore[j] > 0 && id[j] !== id[i]) { const key = [id[i], id[j]].sort((a, b) => a - b).join(); touch.set(key, (touch.get(key) ?? 0) + (j === d ? sin : 1)) }
      }
    }
  }
  // The chart's half the size: distances blend smoothly, so it doesn't need the detail the picture does.
  for (let i = 0; i < cells; i++) {
    const a = Math.floor(i / w) * 2 * W + (i % w) * 2, four = [a, a + 1, a + W, a + W + 1], votes = new Map()
    for (const j of four) votes.set(id[j], (votes.get(id[j]) ?? 0) + border[j])
    const [who, best] = [...votes].sort((p, q) => q[1] - p[1])[0], all = four.reduce((n, j) => n + border[j], 0)
    chart[i * 3] = who * 12 + 6; chart[i * 3 + 1] = code((2 * best - all) / 4 / most); chart[i * 3 + 2] = code(0.5 + four.reduce((n, j) => n + coast[j], 0) / 8 / most)
  }
  function shade(e, n, damp) { const a = e * 0.16 * damp, b = n * 0.16 * damp; return clamp((a * 0.5 - b * 0.5 + 0.707) / Math.hypot(a, b, 1)) }
  function layersAt(x, y, sin, lat) { const p = onBall(((x + 0.5) / W) * 2 * Math.PI - Math.PI, lat); return layers(p[0], p[1], p[2], 14, 4, 140) }

  // ---- Where each label sits: the spot furthest from anything ----
  const g = 512, room = new Float32Array(g * (g / 2)).fill(99), kind = new Int8Array(g * (g / 2)), spots = []
  for (let y = 0; y < g / 2; y++) for (let x = 0; x < g; x++) { const i = Math.floor(((y + 0.5) * W) / g) * W + Math.floor(((x + 0.5) * W) / g); kind[y * g + x] = shore[i] > 0 ? id[i] : -1; spots.push(onBall(((x + 0.5) / g) * 2 * Math.PI - Math.PI, Math.PI / 2 - ((y + 0.5) / g) * 2 * Math.PI)) }
  const labels = {}
  ids.forEach((name, me) => {
    const mine = [], rim = []
    kind.forEach((k, i) => { if (k !== me) return; mine.push(i); const x = i % g, y = i - x; if ([y + ((x + 1) % g), y + ((x + g - 1) % g), i - g, i + g].some((j) => kind[j] !== me)) rim.push(i) })
    let area = 0; for (const i of mine) area += Math.hypot(spots[i][0], spots[i][2])
    const mid = [0, 1, 2].map((k) => mine.reduce((s, i) => s + spots[i][k] * Math.hypot(spots[i][0], spots[i][2]), 0) / area)
    let best = -9, at = mine[0]
    for (const i of mine) { const p = spots[i]; let d = 9; for (const j of rim) { const q = spots[j]; d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])) } const v = d - 0.35 * Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]); if (v > best) (best = v), (at = i) }
    const p = spots[at], share = area * (2 * Math.PI / g) ** 2 / (4 * Math.PI)
    labels[name] = { at: [Math.atan2(p[0], p[2]) / rad, Math.asin(p[1]) / rad].map((v) => Math.round(v * 10) / 10), land: [], share }
  })
  const bad = []
  for (const [key, n] of touch) { const [a, b] = key.split(',').map(Number); if (!friend[a][b]) bad.push([ids[a], ids[b], n]); else if (n > W / 400) { labels[ids[a]].land.push(ids[b]); labels[ids[b]].land.push(ids[a]) } }
  for (const [name, l] of Object.entries(labels)) { console.log(name.padEnd(10), JSON.stringify(l.at), (l.share * 100).toFixed(1) + '%', 'land:', l.land.join(' '), '| sea:', places[name].near.filter((n) => !l.land.includes(n)).join(' ')); delete l.share }
  if (bad.length) console.log('TOUCHING BUT NOT NEIGHBOURS', bad)
  const dir = process.env.OUT ?? 'public/planet'
  mkdirSync(dir, { recursive: true })
  await Promise.all([sharp(paint, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 84, smartSubsample: true }).toFile(dir + '/ground.webp'), sharp(chart, { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true }).toFile(dir + '/lands.webp')])
  writeFileSync(process.env.OUT ? dir + '/ostra.json' : 'src/map/ostra.json', JSON.stringify({ order: ids, regions: labels }, null, 1) + '\n')
}
