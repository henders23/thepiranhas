import * as T from 'three'
import { smooth } from './soldierMotion.ts'
import { ball, bar, box, cup, front, hose, Maker, mark, plating, side, turned, type Blueprint, type Kind, type Look, type P3 } from './mech.ts'
import type { pose } from './playback.ts'

// The Concord's machines. Each has somebody in it: the lit cell is where they keep the mind.
// `build` cuts the parts, one bone to each part that moves. `drive` stands it up for one moment of one pose, and
// works from nothing but the pose, so a skipped or replayed turn always looks the same.
type Pose = ReturnType<typeof pose>
type Seat = { at: T.Vector3; q: T.Quaternion }
export type RobotKind = 'tick' | 'picket' | 'hound' | 'eye' | 'longarm' | 'rampart' | 'mender' | 'walker' | 'colossus'
type Design = { coats?: Partial<Record<Kind, number>>; build: (m: Maker) => void; drive: (r: Rig, p: Pose, phase: number) => void; muzzle: [string, P3]; tall: number }

const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const e = new T.Euler(0, 0, 0, 'YXZ')
const turn = (x: number, y = 0, z = 0) => new T.Quaternion().setFromEuler(e.set(x, y, z, 'YXZ'))
const basis = new T.Matrix4()
const pair = [-1, 1] as const

// Where every part of one machine is, right now.
class Rig {
  readonly seats: Record<string, Seat> = {}
  look: Look | undefined
  put(name: string, at: T.Vector3, q: T.Quaternion) {
    const s = (this.seats[name] ??= { at: v3(), q: new T.Quaternion() })
    s.at.copy(at)
    s.q.copy(q)
    return s
  }
  point(on: string, [x, y, z]: P3) {
    const s = this.seats[on]
    return v3(x, y, z).applyQuaternion(s.q).add(s.at)
  }
  // Bolted to another part, and turned from it.
  hang(name: string, on: string, at: P3, q = turn(0)) {
    return this.put(name, this.point(on, at), this.seats[on].q.clone().multiply(q))
  }
  // A strut from here to there. Struts are built hanging down from their joint.
  strut(name: string, from: T.Vector3, to: T.Vector3, pole: T.Vector3) {
    const y = v3().subVectors(from, to).normalize(), x = v3().crossVectors(y, pole).normalize(), z = v3().crossVectors(x, y)
    return this.put(name, from, new T.Quaternion().setFromRotationMatrix(basis.makeBasis(x, y, z)))
  }
  // Two struts and the knee between them. Says where the end of it got to.
  limb(upper: string, lower: string, from: T.Vector3, to: T.Vector3, a: number, b: number, pole: T.Vector3) {
    const line = v3().subVectors(to, from), far = clamp(line.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998)
    line.normalize()
    const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize(), along = (a * a - b * b + far * far) / (2 * far)
    const knee = from.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along))), end = from.clone().addScaledVector(line, far)
    this.strut(upper, from, knee, pole)
    this.strut(lower, knee, end, pole)
    return end
  }
}
// One foot's part of a stride: on the floor it goes back exactly as fast as the body goes forward, so it stays put.
function tread(p: Pose, offset: number, long: number, lift: number, duty = 0.6) {
  const c = (((p.stride / long + offset) % 1) + 1) % 1, reach = long * duty
  if (c < duty) return { z: reach * (0.5 - c / duty) * p.run, y: 0, up: 0 }
  const s = (c - duty) / (1 - duty)
  return { z: reach * (smooth(s) - 0.5) * p.run, y: Math.sin(Math.PI * s) * lift * p.run, up: Math.sin(Math.PI * s) * p.run }
}
const bob = (p: Pose, long: number, times = 2) => p.run * Math.cos((2 * Math.PI * times * p.stride) / long)
// How it goes down: a jolt, then the drop, then nothing.
const drop = (p: Pose) => ({ down: smooth(p.fall * 1.25), side: p.recoilSide || (p.style ? 1 : -1), jolt: Math.sin(clamp(p.fall * 3) * Math.PI) })

// ---- Bits they've all got ----
const joint = (m: Maker, r: number, w: number, at: P3) => m.put('dark', bar(r, w), at, [0, 0, Math.PI / 2]).put('steel', bar(r * 0.55, w * 1.14, r * 0.55, 10), at, [0, 0, Math.PI / 2])
const piston = (m: Maker, long: number, r: number, at: P3, lean: P3 = [0, 0, 0]) => {
  const t = new T.Vector3(0, -long * 0.32, 0).applyEuler(new T.Euler(...lean, 'YXZ'))
  m.put('dark', bar(r, long * 0.55, r, 8, 0.004), at, lean).put('chrome', bar(r * 0.55, long * 0.6, r * 0.55, 8, 0.003), [at[0] + t.x, at[1] + t.y, at[2] + t.z], lean)
}
const vents = (m: Maker, n: number, w: number, gap: number, at: P3, tilt = 0.5) => { for (let i = 0; i < n; i++) m.put('dark', box(w, 0.012, 0.05, 0.003), [at[0], at[1] + i * gap, at[2]], [tilt, 0, 0]) }
const bolts = (m: Maker, r: number, list: P3[], way: P3 = [Math.PI / 2, 0, 0]) => { for (const at of list) m.put('steel', bar(r, r * 0.9, r * 0.85, 6, 0.002), at, way) }
const lens = (m: Maker, r: number, at: P3, deep = 0.05) => m.put('dark', cup(r * 1.5, deep, r * 0.35, deep * 0.5), at, [Math.PI / 2, 0, 0]).put('glow', ball(r, 0.55, 12, 0), [at[0], at[1], at[2] + deep * 0.02], [Math.PI / 2, 0, 0])
// The jar, the cage round it, and whatever's left of whoever's inside.
const mind = (m: Maker, r: number, h: number, at: P3, lay: P3 = [0, 0, 0]) => {
  m.put('cell', bar(r * 0.82, h * 0.8, r * 0.82, 12, 0.01), at, lay)
  const up = new T.Vector3(0, 1, 0).applyEuler(new T.Euler(...lay, 'YXZ'))
  for (const s of pair) m.put('steel', bar(r, h * 0.16, r, 12), [at[0] + up.x * s * h * 0.46, at[1] + up.y * s * h * 0.46, at[2] + up.z * s * h * 0.46], lay)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, off = new T.Vector3(Math.sin(a) * r * 0.94, 0, Math.cos(a) * r * 0.94).applyEuler(new T.Euler(...lay, 'YXZ'))
    m.put('dark', bar(r * 0.1, h * 0.9, r * 0.1, 6, 0.002), [at[0] + off.x, at[1] + off.y, at[2] + off.z], lay)
  }
}
// A gun with a shroud, along +z from `at`.
const cannon = (m: Maker, r: number, long: number, at: P3, shroud = 0.55) => {
  const [x, y, z] = at
  m.put('steel', bar(r * 0.62, long, r * 0.56, 12), [x, y, z + long / 2], [Math.PI / 2, 0, 0])
  m.put('dark', bar(r, long * shroud, r * 0.9, 12), [x, y, z + (long * shroud) / 2], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 4; i++) m.put('steel', bar(r * 1.08, r * 0.22, r * 1.08, 12, 0.003), [x, y, z + long * shroud * (0.2 + i * 0.22)], [Math.PI / 2, 0, 0])
  m.put('dark', cup(r * 0.95, r * 1.9, r * 0.35), [x, y, z + long], [Math.PI / 2, 0, 0])
}

// ---- The machines ----


// A mine with legs. It comes to you.
const tick: Design = {
  tall: 0.62, muzzle: ['body', [0, 0.05, 0.25]], coats: { paint: 0xb4622a },
  build(m) {
    m.on('body')
      .put('paint', turned([[0, 0.17], [0.09, 0.165], [0.17, 0.12], [0.2, 0.05], [0.2, 0.02]], 16)).put('dark', bar(0.205, 0.045, 0.205, 16), [0, 0, 0]).put('steel', turned([[0.19, -0.02], [0.13, -0.09], [0, -0.1]].reverse() as [number, number][], 14))
      .put('hazard', bar(0.075, 0.03, 0.07, 12), [0, 0.175, 0]).put('glow', ball(0.042, 0.8, 12, 0), [0, 0.19, 0])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52
      m.put('steel', box(0.035, 0.09, 0.03, 0.006), [Math.sin(a) * 0.175, 0.09, Math.cos(a) * 0.175], [-0.62, a, 0])
      m.put('dark', bar(0.012, 0.03, 0.012, 6, 0.002), [Math.sin(a) * 0.11, 0.165, Math.cos(a) * 0.11])
    }
    m.put('dark', box(0.13, 0.07, 0.09, 0.015, [0.8, 0.8]), [0, 0.03, 0.2])
    lens(m, 0.022, [-0.03, 0.035, 0.25]), lens(m, 0.022, [0.03, 0.035, 0.25])
    m.put('decal', mark(0.16, 0.16, [2, 1, 2, 0.5]), [0, 0.105, -0.186], [-0.6, Math.PI, 0])
    for (let i = 0; i < 6; i++) {
      m.on('a' + i)
      joint(m, 0.026, 0.045, [0, 0, 0])
      m.put('steel', box(0.03, 0.2, 0.04, 0.008), [0, -0.1, 0]).put('paint', box(0.042, 0.11, 0.028, 0.008), [0, -0.09, 0.02])
      m.on('b' + i)
      joint(m, 0.021, 0.04, [0, 0, 0])
      m.put('dark', box(0.022, 0.24, 0.03, 0.006, [1.2, 1.6]), [0, -0.12, 0]).put('chrome', turned([[0, -0.29], [0.012, -0.23], [0, -0.225]], 6))
    }
  },
  drive(r, p, phase) {
    const { down, jolt } = drop(p), high = mix(0.24 + 0.012 * Math.sin(phase * 2) + 0.012 * bob(p, 0.42, 2), 0.11, down)
    r.put('body', v3(0, high + 0.12 * jolt, -0.08 * p.hit + 0.1 * p.lunge), turn(0.08 * p.run - 0.25 * p.hit, 0.05 * Math.sin(phase * 0.6) * (1 - p.run), 0.06 * Math.sin(phase * 0.9) + 0.35 * down))
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1, n = i % 3, a = s * (0.7 + n * 0.87), step = tread(p, (n % 2 ? 0.5 : 0) + (s > 0 ? 0.5 : 0), 0.42, 0.09, 0.55), out = v3(Math.sin(a), 0, Math.cos(a))
      const from = r.point('body', [out.x * 0.17, 0.0, out.z * 0.17]), to = out.clone().multiplyScalar(mix(0.41, 0.36, down)).add(v3(0, step.y + 0.005 + 0.1 * jolt, step.z))
      r.limb('a' + i, 'b' + i, from, to, 0.2, 0.29, out.clone().multiplyScalar(0.5).setY(1))
    }
    if (r.look) r.look.power.value *= 0.55 + 0.45 * +(Math.sin(phase * (p.run > 0.1 ? 14 : 5)) > 0)
  },
}

// ---- The ones shaped like people ----
// One set of bones with somebody's proportions, cut to size: `tall` stretches it, `wide` fills it out.
// Arms and legs hang down from their joints. A leg's front faces forwards, and an arm's faces out past the elbow.
type Build = { tall: number; wide: number; long: number; lift: number; gait: number }
const reach = { thigh: 0.43, shin: 0.42, arm: 0.29, fore: 0.26 }
function torso(m: Maker, k: Build) {
  m.size = [k.wide, k.tall, k.wide]
  m.on('hips').put('dark', box(0.23, 0.13, 0.16, 0.03, [0.86, 0.9]), [0, 0.02, 0]).put('paint', front([[-0.075, 0.06], [0.075, 0.06], [0.055, -0.07], [0.02, -0.125], [-0.02, -0.125], [-0.055, -0.07]], 0.04, 0.014), [0, 0, 0.085])
    .put('paint', box(0.17, 0.12, 0.04, 0.014), [0, 0.0, -0.085], [0.12, 0, 0]).put('steel', box(0.235, 0.032, 0.175, 0.01), [0, 0.085, 0])
  for (const s of pair) m.put('paint', side([[-0.06, 0.07], [0.06, 0.07], [0.07, -0.02], [0.02, -0.08], [-0.05, -0.05]], 0.03, 0.01), [s * 0.135, 0.015, 0], [0, 0, s * 0.14])
  // A belly that bends, with plates on the front of it.
  m.on('waist').put('rubber', bar(0.088, 0.24, 0.1, 14), [0, 0.06, -0.005])
  for (let i = 0; i < 3; i++) for (const s of pair) m.put(i === 1 ? 'dark' : 'steel', box(0.062, 0.048, 0.03, 0.009), [s * 0.034, 0.005 + i * 0.055, 0.09 + i * 0.005], [-0.05, s * 0.24, 0])
  for (const s of pair) piston(m, 0.2, 0.014, [s * 0.095, 0.06, 0.005], [0, 0, s * 0.12])
  for (let i = 0; i < 4; i++) m.put('steel', box(0.05, 0.034, 0.045, 0.008), [0, -0.02 + i * 0.05, -0.1])
  m.on('chest').put('dark', front([[-0.11, -0.01], [0.11, -0.01], [0.165, 0.12], [0.175, 0.25], [0.1, 0.315], [-0.1, 0.315], [-0.175, 0.25], [-0.165, 0.12]], 0.17, 0.03))
  for (const s of pair) {
    // Chest, ribs and shoulder blades.
    m.put('paint', front(([[0.008, 0.1], [0.1, 0.085], [0.16, 0.14], [0.17, 0.235], [0.1, 0.29], [0.008, 0.27]] as [number, number][]).map(([x, y]) => [x * s, y] as [number, number]).sort((a, b) => Math.atan2(a[1] - 0.18, a[0] - s * 0.09) - Math.atan2(b[1] - 0.18, b[0] - s * 0.09)), 0.06, 0.02), [0, 0, 0.088], [0, s * 0.16, 0])
    for (let i = 0; i < 2; i++) m.put('paint', box(0.085, 0.036, 0.03, 0.01), [s * 0.072, 0.06 - i * 0.045, 0.088], [0.1, s * 0.35, s * 0.16])
    m.put('paint', box(0.1, 0.2, 0.04, 0.016, [1.15, 1]), [s * 0.1, 0.19, -0.095], [0, s * -0.12, 0])
    m.put('steel', hose([[s * 0.07, 0.08, -0.11], [s * 0.13, 0.0, -0.1], [s * 0.1, -0.1, -0.07]], 0.011))
  }
  m.put('dark', turned([[0.065, 0.29], [0.1, 0.3], [0.092, 0.34], [0.07, 0.345]], 14)).put('rubber', bar(0.045, 0.12, 0.042), [0, 0.35, 0])
  for (const s of pair) {
    const n = s < 0 ? 'l' : 'r'
    m.on(n + 'arm').put('dark', ball(0.06, 1, 14)).put('dark', bar(0.036, 0.22, 0.045, 12), [0, -0.13, 0]).put('paint', box(0.08, 0.14, 0.055, 0.02, [1.12, 1.1]), [0, -0.155, 0.022])
    piston(m, 0.17, 0.012, [0, -0.14, -0.04])
    m.on(n + 'fore')
    joint(m, 0.041, 0.07, [0, 0, 0])
    m.put('dark', bar(0.028, 0.2, 0.038, 12), [0, -0.12, 0]).put('paint', box(0.072, 0.17, 0.078, 0.022, [1.22, 1.15]), [0, -0.115, 0.006]).put('trim', box(0.076, 0.018, 0.08, 0.006), [0, -0.185, 0.005]).put('steel', bar(0.03, 0.03, 0.03, 12), [0, -0.222, 0])
    // Four fingers and a thumb, closed on something.
    m.on(n + 'hand').put('dark', box(0.07, 0.075, 0.032, 0.01), [0, -0.05, 0]).put('steel', box(0.06, 0.05, 0.012, 0.004), [0, -0.05, 0.019])
    for (let f = 0; f < 4; f++) m.put('steel', box(0.014, 0.045, 0.018, 0.004), [-0.027 + f * 0.018, -0.1, -0.006], [0.45, 0, 0]).put('dark', box(0.013, 0.042, 0.016, 0.004), [-0.027 + f * 0.018, -0.124, -0.032], [1.45, 0, 0])
    m.put('dark', box(0.018, 0.05, 0.02, 0.004), [s * -0.042, -0.07, -0.02], [0.7, 0, s * 0.3])
    m.on(n + 'thigh').put('dark', ball(0.066, 1, 14)).put('dark', bar(0.044, 0.34, 0.058, 12), [0, -0.21, 0]).put('paint', side([[-0.045, -0.05], [0.04, -0.03], [0.082, -0.1], [0.082, -0.2], [0.055, -0.33], [-0.02, -0.33]], 0.122, 0.026)).put('trim', box(0.126, 0.02, 0.06, 0.005), [0, -0.285, 0.03])
    piston(m, 0.26, 0.016, [0, -0.2, -0.062])
    m.on(n + 'shin')
    joint(m, 0.05, 0.105, [0, 0, 0])
    m.put('paint', side([[0.03, 0.065], [0.068, 0.05], [0.08, 0], [0.065, -0.05], [0.03, -0.055]], 0.088, 0.018)).put('dark', bar(0.03, 0.34, 0.044, 12), [0, -0.2, -0.008])
      .put('paint', side([[-0.005, -0.06], [0.062, -0.075], [0.066, -0.16], [0.045, -0.345], [-0.02, -0.345], [-0.035, -0.2]], 0.096, 0.02)).put('rubber', ball(0.046, 1.9, 12), [0, -0.15, -0.032])
    piston(m, 0.16, 0.01, [0, -0.3, -0.045])
    m.on(n + 'foot')
    joint(m, 0.034, 0.085, [0, 0, 0])
    m.put('dark', side([[-0.085, -0.066], [-0.085, -0.015], [-0.03, 0.022], [0.04, 0.012], [0.13, -0.032], [0.165, -0.066]], 0.092, 0.016)).put('paint', side([[0.03, 0.03], [0.07, 0.014], [0.142, -0.022], [0.155, -0.048], [0.05, -0.02]], 0.098, 0.012)).put('rubber', box(0.1, 0.018, 0.256, 0.006), [0, -0.07, 0.04])
  }
}
// What goes over the shoulder joint, so an arm can swing under it.
const pads = (m: Maker, r: number, kind: Kind = 'paint') => { for (const s of pair) m.on((s < 0 ? 'l' : 'r') + 'pad').put(kind, ball(r, 0.8, 16, -0.05, 1), [s * 0.02, -0.005, 0], [0, 0, s * -0.55]).put(kind, box(r * 0.5, r * 1.15, r * 1.5, 0.014, [0.8, 1.15]), [s * (r * 0.72 + 0.01), -r * 0.4, 0], [0, 0, s * -0.06]) }
// A skull, a jaw and a brow. What looks out of it is up to whoever it's for.
const skull = (m: Maker, jaw: Kind = 'steel') => m.on('head').put('paint', side([[-0.1, 0.085], [-0.105, 0.165], [-0.06, 0.225], [0.01, 0.24], [0.07, 0.215], [0.1, 0.16], [0.085, 0.128], [-0.03, 0.06]], 0.142, 0.034))
  .put('dark', side([[-0.07, 0.03], [-0.06, 0.14], [0.08, 0.145], [0.088, 0.09], [0.06, 0.02], [0.0, 0.0]], 0.118, 0.02)).put(jaw, side([[0.0, 0.0], [0.02, 0.055], [0.094, 0.082], [0.1, 0.03], [0.072, -0.012]], 0.098, 0.018))
const ears = (m: Maker, r: number) => { for (const s of pair) m.put('dark', bar(r, 0.025, r * 0.85, 12), [s * 0.073, 0.115, -0.01], [0, 0, Math.PI / 2]).put('steel', bar(r * 0.5, 0.034, r * 0.5, 8), [s * 0.073, 0.115, -0.01], [0, 0, Math.PI / 2]) }

const firing = (p: Pose) => p.shot.aim || (p.fireTime >= 0 ? smooth(p.fireTime / 0.24) * (1 - smooth((p.fireTime - 0.76) / 0.24)) : 0)
// Stands it up, walks it, and lets it fall. Arms come after, since they depend on what they're holding.
function carry(r: Rig, p: Pose, phase: number, k: Build, twist = 0) {
  const { down, side: s, jolt } = drop(p), still = 1 - p.run, aim = firing(p), beat = (2 * Math.PI * p.stride) / k.long
  const at = (x: number, y: number, z: number): P3 => [x * k.wide, y * k.tall, z * k.wide]
  const high = mix(0.9 - 0.035 * p.run - 0.012 * aim + 0.018 * bob(p, k.long) + 0.004 * Math.sin(phase * 1.3) * still - 0.24 * p.crouch, 0.15 * (k.wide / k.tall), down) * k.tall
  // It goes over backwards, hips first.
  r.put('hips', v3(0.025 * Math.sin(beat) * p.run * k.wide, high, (-0.07 * p.hit - 0.36 * down) * k.tall), turn(0.07 * p.run - 1.3 * down, 0.14 * Math.sin(beat) * p.run * k.gait + twist * 0.4 + s * 0.3 * down, 0.03 * Math.sin(beat) * p.run * k.gait + s * (0.16 * down + 0.1 * jolt)))
  r.hang('waist', 'hips', at(0, 0.11, 0), turn(0.05 * p.run + 0.08 * p.crouch - 0.16 * p.hit + 0.12 * p.lunge, -0.1 * Math.sin(beat) * p.run * k.gait + twist * 0.3, 0))
  r.hang('chest', 'waist', at(0, 0.16, 0), turn(0.07 * p.run + 0.03 * aim - 0.24 * p.hit - 0.05 * p.kick + 0.2 * p.lunge - 0.08 * down, -0.16 * Math.sin(beat) * p.run * k.gait + twist * 0.3 + 0.3 * s * p.hit, 0.01 * Math.sin(phase * 1.3) * still))
  // It looks about in jerks, not like a person would.
  const glance = Math.round(Math.sin(phase * 0.31) * 2) * 0.22 * still * (1 - aim) * (1 - down)
  r.hang('head', 'chest', at(0, 0.385, 0.012), turn(-0.1 * p.run + 0.25 * down - 0.15 * p.hit - p.pitch * 0.5, glance - twist, 0.4 * s * down))
  for (const q of pair) {
    const n = q < 0 ? 'l' : 'r', step = tread(p, q < 0 ? 0 : 0.5, k.long, k.lift, 0.58), from = r.point('hips', at(q * 0.095, 0, 0))
    // Feet a bit apart, one forward: how anybody stands with something heavy.
    const ankle = v3(q * (0.13 + 0.05 * down) * k.wide, 0.079 * k.tall + step.y, step.z - (still * q * 0.11 + 0.12 * p.crouch * q) * k.wide + (0.34 - 0.13 * q * s) * down * k.tall)
    const end = r.limb(n + 'thigh', n + 'shin', from, ankle, reach.thigh * k.tall, reach.shin * k.tall, v3(q * (0.16 + 0.3 * down), 0.9 * down, 1))
    // Heel first, then off the toe.
    r.put(n + 'foot', end, turn(0.55 * step.up * (step.z < 0 ? 1 : -0.5) - 0.7 * down, q * (0.16 * still + 0.5 * down)))
  }
  return { at, aim, down, s, still, beat, limp: smooth((p.fall - 0.25) / 0.4) }
}
// An arm from its shoulder to wherever the hand has to be, with the elbow out to the side.
function arm(r: Rig, k: Build, q: number, hand: T.Vector3, pole = v3(q * 0.75, -0.75, -0.45)) {
  const n = q < 0 ? 'l' : 'r', from = r.point('chest', [q * 0.212 * k.wide, 0.235 * k.tall, 0])
  r.limb(n + 'arm', n + 'fore', from, hand, reach.arm * k.tall, reach.fore * k.tall, pole)
  r.hang(n + 'hand', n + 'fore', [0, -0.235 * k.tall, 0], turn(0.15, 0, 0))
  // The pad follows the arm about a third of the way up.
  const out = clamp(v3().subVectors(hand, from).dot(v3(0, 0, 1).applyQuaternion(r.seats.chest.q)) / (0.5 * k.tall), -1, 1)
  r.hang(n + 'pad', 'chest', [q * 0.212 * k.wide, 0.245 * k.tall, 0], turn(-0.35 * out, 0, q * -0.18))
}
// It lets go of whatever it was holding, and that ends up flat on the floor beside it.
function letGo(r: Rig, k: Build, c: ReturnType<typeof carry>) {
  const g = r.seats.gun, k2 = c.limp
  g.at.lerp(v3(0.52 * k.tall, 0.07 * k.wide, -0.62 * k.tall), k2)
  g.q.slerp(turn(0, 0.5 + 0.5 * c.s, Math.PI / 2), k2)
}
// Both hands to the gun, and the gun to the shoulder, or down across the body when there's nobody to point it at.
function shoulder(r: Rig, p: Pose, k: Build, c: ReturnType<typeof carry>, ready: P3, rest: P3, hold: P3, fore: P3) {
  const lower = (1 - c.aim) * (1 - c.down), spot = ready.map((v, i) => mix(v, rest[i], lower)) as P3
  const [x, y, z] = c.at(...spot)
  r.hang('gun', 'chest', [x, y - 0.1 * c.down, z - 0.06 * p.kick + 0.2 * p.lunge], turn(0.5 * lower * (1 - 0.4 * p.run) - p.pitch - 0.05 * p.kick + 0.3 * c.down, -0.75 * lower - 0.5 * c.down, 0.25 * lower))
  letGo(r, k, c)
  for (const q of pair) {
    const hand = r.point('gun', q > 0 ? hold : fore).lerp(v3(q * (0.5 + 0.08 * p.style) * k.tall, 0.06, -0.72 * k.tall + 0.2 * q), q < 0 ? c.limp : 0)
    arm(r, k, q, hand)
  }
}

// The line soldier. They made it look like a person because people stop for a person.
const line: Build = { tall: 0.95, wide: 0.98, long: 1.2, lift: 0.13, gait: 1 }
const picket: Design = {
  tall: 1.78, muzzle: ['gun', [0, 0.005, 0.6]],
  build(m) {
    torso(m, line), pads(m, 0.085), skull(m)
    for (const s of pair) m.put('glow', box(0.034, 0.011, 0.014, 0.003), [s * 0.03, 0.118, 0.094], [0, s * 0.3, s * 0.12])
    ears(m, 0.03)
    m.put('trim', box(0.03, 0.02, 0.15, 0.006), [0, 0.243, -0.01], [0.06, 0, 0])
    m.on('chest').put('decal', mark(0.06, 0.06, [1, 0, 1, 1]), [0.088, 0.2, 0.135], [0, 0.16, 0]).put('trim', box(0.1, 0.018, 0.02, 0.005), [-0.09, 0.262, 0.112], [0, -0.16, 0])
    mind(m, 0.042, 0.17, [0, 0.19, -0.155])
    m.put('dark', bar(0.005, 0.24, 0.003, 6, 0.001), [-0.11, 0.38, -0.12], [-0.12, 0, 0])
    m.on('rpad').put('decal', mark(0.07, 0.07, [0, 0, 1, 1]), [0.109, 0.02, 0], [0, Math.PI / 2, 0])
    m.size = [1, 1, 1]
    m.on('gun').put('dark', side([[-0.24, -0.055], [-0.24, 0.035], [-0.1, 0.04], [0.02, 0.055], [0.22, 0.045], [0.24, -0.01], [0.05, -0.04], [-0.1, -0.02]], 0.05, 0.01)).put('paint', box(0.058, 0.04, 0.17, 0.008), [0, 0.012, 0.07]).put('steel', box(0.03, 0.13, 0.05, 0.008), [0, -0.095, 0.05], [-0.15, 0, 0]).put('dark', box(0.028, 0.09, 0.035, 0.006), [0, -0.07, -0.07], [0.25, 0, 0])
      .put('dark', box(0.03, 0.035, 0.1, 0.006), [0, 0.072, 0.0]).put('glow', bar(0.009, 0.006, 0.009, 8, 0.001), [0, 0.076, 0.053], [Math.PI / 2, 0, 0])
    cannon(m, 0.022, 0.36, [0, 0.005, 0.22], 0.5)
  },
  drive(r, p, phase) {
    const c = carry(r, p, phase, line, -0.3 * firing(p))
    shoulder(r, p, line, c, [0.1, 0.27, 0.27], [0.07, 0.09, 0.25], [0, -0.05, -0.08], [-0.01, -0.03, 0.18])
  },
}

// The patient one. It finds somebody, and then it takes its time.
const thin: Build = { tall: 1.06, wide: 0.9, long: 1.25, lift: 0.14, gait: 0.8 }
const longarm: Design = {
  tall: 1.98, muzzle: ['gun', [0, 0.02, 0.98]], coats: { paint: 0x55565a, trim: 0x33263f, glow: 0xc45cff },
  build(m) {
    torso(m, thin), pads(m, 0.072), skull(m, 'dark')
    // One big eye and two small ones, under a hood.
    lens(m, 0.03, [0.026, 0.122, 0.096], 0.07), lens(m, 0.011, [-0.032, 0.137, 0.092], 0.035), lens(m, 0.011, [-0.036, 0.1, 0.094], 0.035)
    m.put('trim', side([[-0.135, 0.02], [-0.14, 0.18], [-0.07, 0.262], [0.06, 0.262], [0.135, 0.19], [0.07, 0.222], [-0.04, 0.215], [-0.095, 0.15]].reverse() as [number, number][], 0.176, 0.016))
    for (const s of pair) m.put('trim', side([[-0.13, 0.0], [-0.135, 0.18], [-0.05, 0.24], [0.03, 0.23], [-0.03, 0.1], [-0.06, 0.0]], 0.014, 0.005), [s * 0.083, 0, 0])
    m.on('chest').put('decal', mark(0.12, 0.06, [2, 1, 2, 0.5]), [-0.088, 0.2, 0.129], [0, -0.16, 0])
    mind(m, 0.046, 0.2, [0, 0.17, -0.16])
    // Strips of cloth, or something like it, down its back and off its belt.
    for (const s of pair) m.put('trim', front([[-0.06, 0.1], [0.06, 0.1], [0.07, -0.2], [0.03, -0.36], [-0.05, -0.3]], 0.012, 0.004), [s * 0.115, 0.17, -0.135], [0.16, s * -0.1, s * 0.05])
    m.on('hips').put('trim', front([[-0.05, 0.0], [0.05, 0.0], [0.042, -0.24], [0.0, -0.3], [-0.045, -0.25]], 0.012, 0.004), [0, 0.06, 0.112], [-0.05, 0, 0])
    m.size = [1, 1, 1]
    m.on('gun').put('dark', side([[-0.34, -0.09], [-0.34, 0.03], [-0.16, 0.045], [0.2, 0.05], [0.24, -0.02], [-0.06, -0.04], [-0.2, -0.03]], 0.046, 0.01)).put('paint', side([[-0.1, -0.03], [-0.12, 0.06], [0.3, 0.06], [0.36, 0.0], [0.26, -0.035]], 0.06, 0.012)).put('dark', box(0.028, 0.1, 0.036, 0.006), [0, -0.075, -0.09], [0.25, 0, 0])
      .put('dark', bar(0.026, 0.24, 0.026, 12), [0, 0.115, 0.02], [Math.PI / 2, 0, 0]).put('steel', box(0.02, 0.04, 0.05, 0.004), [0, 0.075, 0.0])
    lens(m, 0.019, [0, 0.115, 0.14], 0.04)
    for (const s of pair) m.put('steel', box(0.011, 0.034, 0.66, 0.004), [s * 0.019, 0.02, 0.64])
    for (let i = 0; i < 6; i++) m.put('copper', turned([[0.024, -0.011], [0.036, -0.011], [0.036, 0.011], [0.024, 0.011]], 10), [0, 0.02, 0.42 + i * 0.065], [Math.PI / 2, 0, 0])
    m.put('dark', box(0.058, 0.052, 0.05, 0.01), [0, 0.02, 0.95]).put('glow', box(0.01, 0.014, 0.58, 0.003), [0, 0.02, 0.62]).put('steel', box(0.03, 0.03, 0.14, 0.006), [0, -0.035, 0.3])
  },
  drive(r, p, phase) {
    const c = carry(r, p, phase, thin, -0.35 * firing(p))
    shoulder(r, p, thin, c, [0.1, 0.25, 0.3], [0.06, 0.07, 0.27], [0, -0.06, -0.1], [-0.01, -0.045, 0.24])
    // It has to charge, and you can see it do it.
    if (r.look && p.fireTime >= 0) r.look.power.value *= 1 + 2.4 * smooth(p.fireTime / 0.29) * (1 - smooth((p.fireTime - 0.29) / 0.2))
  },
}

// A door with somebody behind it.
const broad: Build = { tall: 1.08, wide: 1.28, long: 1.1, lift: 0.12, gait: 0.7 }
const rampart: Design = {
  tall: 2.02, muzzle: ['gun', [0, 0.02, 0.36]], coats: { glow: 0xff7a1c },
  build(m) {
    torso(m, broad), pads(m, 0.1), skull(m, 'paint')
    m.put('glow', box(0.105, 0.013, 0.014, 0.003), [0, 0.114, 0.097]).put('paint', side([[0.06, 0.13], [0.115, 0.135], [0.1, 0.19], [0.03, 0.245]], 0.155, 0.014))
    ears(m, 0.036)
    m.on('chest').put('paint', box(0.3, 0.07, 0.2, 0.025, [0.8, 0.8]), [0, 0.315, -0.01])
    for (const s of pair) mind(m, 0.038, 0.17, [s * 0.06, 0.2, -0.16])
    m.size = [1, 1, 1]
    // Three leaves of plate, bent round whoever's behind it, with a slot to look through.
    m.on('shield').put('paint', front([[-0.17, -0.78], [0.17, -0.78], [0.19, -0.7], [0.19, 0.5], [0.14, 0.58], [-0.14, 0.58], [-0.19, 0.5], [-0.19, -0.7]], 0.045, 0.016)).put('trim', box(0.384, 0.06, 0.05, 0.008), [0, 0.1, 0.004]).put('steel', front([[-0.13, -0.66], [0.13, -0.66], [0.13, -0.02], [-0.13, -0.02]], 0.03, 0.01), [0, 0, 0.022])
      .put('dark', box(0.25, 0.06, 0.06, 0.01), [0, 0.43, 0.002]).put('glow', box(0.2, 0.014, 0.066, 0.003), [0, 0.43, 0.002]).put('decal', mark(0.2, 0.2, [0, 0, 1, 1]), [0, 0.265, 0.0235]).put('hazard', box(0.33, 0.045, 0.052, 0.008), [0, -0.735, 0.002])
      .put('dark', box(0.05, 0.3, 0.05, 0.01), [0, 0.02, -0.05]).put('steel', bar(0.018, 0.16, 0.018, 10), [0, 0.02, -0.09])
    bolts(m, 0.016, [[-0.11, -0.62, 0.04], [0.11, -0.62, 0.04], [-0.11, -0.06, 0.04], [0.11, -0.06, 0.04]])
    for (const s of pair) m.put('paint', front(([[0, -0.7], [0.1, -0.62], [0.13, 0.4], [0, 0.5]] as [number, number][]).map(([x, y]) => [x * s, y] as [number, number]).sort((a, b) => Math.atan2(a[1], a[0] - s * 0.06) - Math.atan2(b[1], b[0] - s * 0.06)), 0.04, 0.014), [s * 0.185, 0, -0.004], [0, s * 0.55, 0]).put('steel', bar(0.014, 1.1, 0.014, 8), [s * 0.19, -0.1, 0.006])
    m.on('gun').put('dark', side([[-0.1, -0.03], [-0.1, 0.05], [0.16, 0.055], [0.18, -0.02]], 0.07, 0.012)).put('dark', box(0.032, 0.1, 0.045, 0.008), [0, -0.06, -0.05], [0.2, 0, 0]).put('steel', bar(0.055, 0.05, 0.055, 14), [0, -0.05, 0.08], [0, 0, Math.PI / 2])
    cannon(m, 0.03, 0.2, [0, 0.02, 0.14], 0.6)
  },
  drive(r, p, phase) {
    const c = carry(r, p, phase, broad, 0.12 * (1 - p.run)), open = c.aim
    // The shield stays up and square to you. It only leans out of the way to shoot.
    const held = r.point('chest', c.at(-0.13 - 0.08 * open, 0.04, 0.4 - 0.05 * p.hit)), yaw = 0.1 + 0.28 * open
    r.put('shield', held.clone().setY(Math.max(0.82, held.y)).lerp(v3(-0.55, 0.08, 0.1), c.down), turn(-0.06 + 0.05 * p.run - 0.25 * p.hit, -yaw).slerp(turn(-Math.PI / 2 + 0.06, 0.5 * c.s), c.down))
    arm(r, broad, -1, r.point('shield', [0, 0.02, -0.09]).lerp(v3(-0.58, 0.08, -0.5), c.limp))
    const low = 1 - c.aim, [x, y, z] = c.at(mix(0.2, 0.235, low), mix(0.21, -0.06, low), mix(0.36, 0.2, low))
    r.hang('gun', 'chest', [x, y - 0.1 * c.down, z - 0.06 * p.kick], turn(0.4 * low - p.pitch - 0.08 * p.kick, -0.08, 0))
    letGo(r, broad, c)
    arm(r, broad, 1, r.point('gun', [0, -0.05, -0.07]))
  },
}

// The one you hear before you see: the same shape as the others, and half as big again.
const huge: Build = { tall: 1.36, wide: 1.72, long: 1.5, lift: 0.17, gait: 0.8 }
const walker: Design = {
  tall: 2.55, muzzle: ['gun', [0, 0, 0.78]],
  build(m) {
    torso(m, huge), pads(m, 0.104)
    // A small head, a long way down between its shoulders.
    m.on('head').put('paint', side([[-0.08, 0.02], [-0.085, 0.1], [-0.03, 0.15], [0.05, 0.14], [0.095, 0.08], [0.08, 0.055], [-0.02, 0.02]], 0.118, 0.026)).put('dark', side([[-0.06, 0.0], [-0.05, 0.07], [0.078, 0.07], [0.07, 0.0]], 0.1, 0.014)).put('steel', box(0.07, 0.035, 0.03, 0.008), [0, 0.01, 0.075]).put('glow', box(0.08, 0.014, 0.014, 0.003), [0, 0.05, 0.08])
    m.on('chest').put('paint', front([[-0.15, 0.28], [0.15, 0.28], [0.11, 0.39], [-0.11, 0.39]], 0.07, 0.022), [0, 0, -0.1]).put('paint', box(0.2, 0.06, 0.06, 0.018), [0, 0.305, 0.085], [-0.35, 0, 0]).put('decal', mark(0.075, 0.075, [2, 0, 1, 1]), [-0.088, 0.19, 0.1365], [0, -0.16, 0])
      .put('dark', box(0.2, 0.22, 0.09, 0.022), [0, 0.16, -0.15])
    vents(m, 4, 0.15, 0.036, [0, 0.09, -0.198], -0.5)
    mind(m, 0.045, 0.18, [0, 0.325, -0.165], [0, 0, Math.PI / 2])
    for (const s of pair) m.put('steel', bar(0.02, 0.2, 0.018, 10), [s * 0.115, 0.34, -0.16], [-0.2, 0, 0]).put('dark', cup(0.024, 0.05, 0.006), [s * 0.115, 0.44, -0.18], [-0.2, 0, 0])
    m.on('lpad').put('decal', mark(0.085, 0.085, [0, 0, 1, 1]), [-0.1285, 0.015, 0], [0, -Math.PI / 2, 0])
    m.size = [1, 1, 1]
    // Six barrels, and a drum to feed them.
    m.on('gun').put('dark', side([[-0.28, -0.07], [-0.3, 0.06], [-0.14, 0.11], [0.16, 0.1], [0.22, 0.03], [0.2, -0.08]], 0.15, 0.02)).put('paint', side([[-0.2, 0.05], [-0.14, 0.125], [0.14, 0.115], [0.2, 0.04], [0.1, 0.0], [-0.16, 0.0]], 0.17, 0.018)).put('steel', bar(0.11, 0.12, 0.11, 18), [0, -0.13, 0.02], [0, 0, Math.PI / 2]).put('hazard', bar(0.113, 0.03, 0.113, 18), [0, -0.13, 0.02], [0, 0, Math.PI / 2])
      .put('dark', box(0.05, 0.13, 0.06, 0.012), [0.02, -0.11, -0.2], [0.2, 0, 0]).put('steel', bar(0.02, 0.2, 0.02, 10), [-0.08, 0.16, 0.1], [0, 0, Math.PI / 2]).put('dark', bar(0.085, 0.12, 0.08, 16), [0, 0, 0.27], [Math.PI / 2, 0, 0])
    m.on('spin').put('dark', bar(0.03, 0.4, 0.03, 8), [0, 0, 0.2], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 6; i++) m.put('steel', cup(0.019, 0.48, 0.007, 0.06, 0.019, 9), [Math.sin((i * Math.PI) / 3) * 0.05, Math.cos((i * Math.PI) / 3) * 0.05, 0.24], [Math.PI / 2, 0, 0])
    for (const z of [0.14, 0.4]) m.put('dark', bar(0.077, 0.03, 0.077, 16, 0.006), [0, 0, z], [Math.PI / 2, 0, 0])
  },
  drive(r, p, phase) {
    const c = carry(r, p, phase, huge, -0.12)
    // Too heavy to shoulder. It fires from the hip.
    const low = 1 - c.aim, [x, y, z] = c.at(0.13, mix(0.02, -0.06, low), 0.26)
    r.hang('gun', 'chest', [x, y, z - 0.05 * p.kick], turn(0.16 * low - p.pitch - 0.02 * p.kick - 0.05 * p.run, 0.12 - 0.3 * low - 0.4 * c.down, 0))
    letGo(r, huge, c)
    r.hang('spin', 'gun', [0, 0, 0.3], turn(0, 0, p.fireTime >= 0 ? 26 * p.fireTime * p.fireTime : 0))
    arm(r, huge, 1, r.point('gun', [0.02, -0.08, -0.19]), v3(0.7, -0.3, -0.7))
    arm(r, huge, -1, r.point('gun', [-0.09, 0.17, 0.1]).lerp(v3(-0.75, 0.12, -0.85), c.limp))
  },
}

// ---- And the ones that aren't ----
// The hound. It used to be a drone with a bad temper. Now it has teeth.
const hound: Design = {
  tall: 0.98, muzzle: ['head', [0, 0, 0.34]], coats: { paint: 0x4a4d52, trim: 0x9c2c1c },
  build(m) {
    m.on('chest').put('paint', side([[-0.24, -0.06], [-0.2, 0.1], [0.05, 0.15], [0.24, 0.1], [0.28, -0.02], [0.16, -0.15], [-0.05, -0.12]], 0.23, 0.03)).put('trim', side([[-0.16, 0.1], [0.04, 0.165], [0.2, 0.125], [0.18, 0.08], [-0.1, 0.06]], 0.12, 0.012))
      .put('dark', box(0.25, 0.05, 0.3, 0.012), [0, -0.07, 0.03]).put('steel', box(0.15, 0.03, 0.2, 0.008), [0, -0.145, 0.06])
    for (const s of pair) joint(m, 0.055, 0.06, [s * 0.13, -0.02, 0.16]), m.put('decal', mark(0.12, 0.12, [2, 2, 1, 1]), [s * 0.1165, 0.02, -0.02], [0, (s * Math.PI) / 2, 0])
    for (let i = 0; i < 4; i++) m.put('dark', side([[-0.03, 0], [-0.05, 0.075 - i * 0.006], [0.0, 0.05], [0.03, 0]], 0.02, 0.004), [0, 0.13 - Math.abs(i - 1.5) * 0.012, 0.16 - i * 0.1])
    m.on('rump').put('paint', side([[-0.22, 0.02], [-0.16, 0.1], [0.1, 0.09], [0.12, -0.05], [-0.05, -0.1], [-0.2, -0.06]], 0.19, 0.025)).put('rubber', bar(0.07, 0.14, 0.075), [0, 0, 0.14], [Math.PI / 2, 0, 0])
    mind(m, 0.048, 0.17, [0, 0.105, -0.05], [Math.PI / 2, 0, 0])
    for (const s of pair) joint(m, 0.052, 0.05, [s * 0.11, -0.01, -0.12]), m.put('steel', hose([[s * 0.08, 0.02, 0.24], [s * 0.115, 0.03, 0.12], [s * 0.09, 0.05, 0.02]], 0.012))
    m.on('neck').put('rubber', bar(0.05, 0.2, 0.06), [0, -0.08, 0]).put('steel', bar(0.066, 0.02, 0.066, 12, 0.004), [0, -0.05, 0]).put('steel', bar(0.07, 0.02, 0.07, 12, 0.004), [0, -0.11, 0])
    m.on('head').put('paint', side([[-0.11, -0.01], [-0.09, 0.08], [0.02, 0.095], [0.2, 0.045], [0.27, 0.0], [0.2, -0.015]], 0.13, 0.018)).put('dark', side([[-0.1, -0.04], [-0.06, 0.02], [0.22, 0.0], [0.16, -0.03]], 0.115, 0.01))
    for (const s of pair) {
      m.put('glow', box(0.012, 0.018, 0.06, 0.003), [s * 0.063, 0.045, 0.085], [0.18, s * -0.1, 0]).put('dark', side([[-0.1, 0.05], [-0.17, 0.14], [-0.03, 0.09]], 0.012, 0.003), [s * 0.055, 0, 0])
      for (let i = 0; i < 4; i++) m.put('chrome', turned([[0, -0.05], [0.009, 0], [0, 0.002]], 5), [s * 0.045, -0.01, 0.09 + i * 0.045])
    }
    m.on('jaw').put('steel', side([[-0.03, -0.03], [-0.02, 0.01], [0.24, 0.0], [0.2, -0.035]], 0.1, 0.01))
    for (const s of pair) for (let i = 0; i < 4; i++) m.put('chrome', turned([[0, 0.055], [0.009, 0], [0, -0.002]].reverse() as [number, number][], 5), [s * 0.036, 0.0, 0.075 + i * 0.043])
    m.on('tail').put('dark', bar(0.012, 0.3, 0.004, 7, 0.002), [0, 0.13, 0]).put('glow', ball(0.014, 1, 8), [0, 0.285, 0])
    for (const n of ['fl', 'fr', 'bl', 'br']) {
      const back = n[0] === 'b'
      m.on(n + 'a').put('dark', box(0.055, 0.27, 0.07, 0.012, [1.1, 1.5]), [0, -0.13, 0]).put('paint', side(back ? [[-0.07, 0.05], [0.06, 0.05], [0.07, -0.08], [0.02, -0.2], [-0.03, -0.18]] : [[-0.05, 0.05], [0.06, 0.04], [0.05, -0.18], [-0.01, -0.2]], 0.078, 0.014))
      m.on(n + 'b')
      joint(m, 0.036, 0.075, [0, 0, 0])
      m.put('steel', box(0.036, 0.28, 0.04, 0.008, [1.2, 1.5]), [0, -0.15, 0]).put('paint', box(0.052, 0.14, 0.02, 0.006), [0, -0.1, 0.026])
      piston(m, 0.18, 0.011, [0, -0.1, -0.034])
      m.put('rubber', ball(0.034, 0.8, 10), [0, -0.3, 0])
      for (const f of [-0.02, 0.02]) m.put('chrome', turned([[0, -0.06], [0.01, 0], [0, 0.004]], 5), [f, -0.295, 0.025], [-1.1, 0, 0])
    }
  },
  drive(r, p, phase) {
    const { down, side: s } = drop(p), still = 1 - p.run, long = 1.5, beat = (2 * Math.PI * p.stride) / long, leap = p.lunge
    const high = mix(0.52 + 0.035 * p.run * Math.cos(beat * 2) + 0.008 * Math.sin(phase * 1.6) * still - 0.06 * p.wind, 0.15, down)
    r.put('chest', v3(0, high + 0.12 * leap, 0.2 - 0.14 * p.wind + 0.22 * leap - 0.1 * p.hit), turn(0.12 * p.run * Math.sin(beat * 2) + 0.12 * p.wind - 0.25 * leap - 0.15 * p.hit + 0.08 * down, s * 0.2 * down, s * (0.9 * down + 0.2 * p.hit)))
    r.hang('rump', 'chest', [0, 0, -0.38], turn(-0.2 * p.run * Math.sin(beat * 2) + 0.2 * leap - 0.1 * down, 0.08 * Math.sin(phase * 0.8) * still - 0.25 * s * down, 0))
    r.hang('tail', 'rump', [0, 0.05, -0.2], turn(-0.9 + 0.3 * p.run - 0.6 * down, 0.4 * Math.sin(phase * 2.2) * (1 - down), 0))
    // Nose down and hunting, until there's something to bite.
    const nose = Math.round(Math.sin(phase * 0.4) * 2) * 0.17 * still * (1 - p.wind) * (1 - down)
    r.hang('head', 'chest', [0, 0.13 - 0.1 * p.wind + 0.04 * leap - 0.16 * down, 0.38 + 0.12 * leap], turn(0.22 * still * (1 - p.wind) - 0.1 * p.run - 0.3 * leap, nose, -s * 0.5 * down))
    r.strut('neck', r.point('head', [0, 0.02, -0.06]), r.point('chest', [0, 0.05, 0.22]), v3(0, 1, 0))
    r.hang('jaw', 'head', [0, -0.03, -0.02], turn(0.06 + 0.75 * p.wind + 0.1 * p.run + 0.3 * down - 0.02 * leap))
    for (const n of ['fl', 'fr', 'bl', 'br']) {
      const back = n[0] === 'b', k = n[1] === 'l' ? -1 : 1, step = tread(p, (back ? 0.5 : 0) + (k > 0 ? 0.12 : 0), long, 0.16, 0.42)
      const from = back ? r.point('rump', [k * 0.12, -0.01, -0.12]) : r.point('chest', [k * 0.15, -0.02, 0.16])
      const to = v3(k * (0.17 + 0.03 * p.wind), 0.045 + step.y, (back ? -0.32 : 0.38) + step.z - (back ? 0.12 : -0.25) * leap).lerp(v3(k * 0.16 + s * 0.42, 0.06 + (k === s ? 0 : 0.12), back ? -0.4 : 0.42), down)
      r.limb(n + 'a', n + 'b', from, to, 0.26, 0.31, back ? v3(k * 0.1, 0, 1) : v3(k * 0.1, 0, -1))
    }
  },
}

// A lens that flies.
const eye: Design = {
  tall: 1.75, muzzle: ['gun', [0, 0, 0.26]],
  build(m) {
    m.on('ball').put('paint', ball(0.17, 1, 20, -1, 0.55), [0, 0, 0], [Math.PI / 2, 0, 0]).put('dark', ball(0.158, 1, 20), [0, 0, 0]).put('steel', turned([[0.105, 0.12], [0.15, 0.1], [0.155, 0.12], [0.12, 0.165], [0.095, 0.165], [0.085, 0.11]], 20), [0, 0, 0], [Math.PI / 2, 0, 0])
      .put('glow', ball(0.072, 0.45, 16, 0), [0, 0, 0.125], [Math.PI / 2, 0, 0]).put('chrome', turned([[0.062, 0.146], [0.08, 0.15], [0.086, 0.14]], 18), [0, 0, 0.012], [Math.PI / 2, 0, 0])
    lens(m, 0.014, [0.1, 0.09, 0.14], 0.04)
    m.on('ring').put('paint', turned([[0.2, -0.035], [0.245, -0.03], [0.26, 0], [0.245, 0.03], [0.2, 0.035], [0.2, -0.035]], 24)).put('trim', turned([[0.246, -0.014], [0.264, -0.01], [0.264, 0.01], [0.246, 0.014]], 24)).put('dark', box(0.08, 0.09, 0.14, 0.02), [0, 0.02, -0.25]).put('decal', mark(0.075, 0.075, [2, 0, 1, 1]), [0, 0.0655, -0.25], [-Math.PI / 2, 0, 0])
    mind(m, 0.036, 0.12, [0, 0.05, -0.335], [0, 0, Math.PI / 2])
    for (const s of pair) m.put('steel', bar(0.02, 0.07, 0.02, 8), [s * 0.185, 0, 0], [0, 0, Math.PI / 2]), m.put('dark', bar(0.004, 0.28, 0.002, 5, 0.001), [s * 0.04, 0.19, -0.27], [-0.25, 0, s * -0.12])
    for (let i = 0; i < 3; i++) {
      const a = Math.PI + (i * 2 * Math.PI) / 3, x = Math.sin(a) * 0.43, z = Math.cos(a) * 0.43
      m.on('ring').put('dark', box(0.035, 0.03, 0.2, 0.008), [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], [0, a, 0]).put('paint', turned([[0.125, -0.045], [0.15, -0.04], [0.155, 0.02], [0.14, 0.04], [0.125, 0.035], [0.125, -0.045]], 18), [x, 0, z]).put('steel', bar(0.03, 0.05, 0.022, 10), [x, 0, z])
      for (let k = 0; k < 3; k++) m.put('dark', box(0.25, 0.008, 0.014, 0.002), [x, -0.028, z], [0, (k * Math.PI) / 3 + a, 0])
      m.put('glow', ball(0.01, 1, 8), [x + Math.sin(a) * 0.155, 0, z + Math.cos(a) * 0.155])
      m.on('fan' + i)
      for (let k = 0; k < 5; k++) m.put('rubber', box(0.11, 0.004, 0.03, 0.001), [Math.cos(k * 1.2566) * 0.065, 0.008, -Math.sin(k * 1.2566) * 0.065], [0.35, k * 1.2566, 0])
    }
    m.on('gun').put('dark', box(0.05, 0.055, 0.16, 0.012), [0, 0, 0])
    cannon(m, 0.016, 0.17, [0, 0, 0.07], 0.5)
    m.put('steel', bar(0.018, 0.07, 0.018, 8), [0, 0.045, -0.01])
  },
  drive(r, p, phase) {
    const { down, side: s } = drop(p), up = 1 - down, land = clamp(p.fall * 1.5) ** 2
    // Shot out of the air it drops like what it is, and bounces once.
    const high = p.fall > 0 ? mix(1.32, 0.17, land) + 0.12 * Math.sin(clamp((p.fall - 0.66) * 4) * Math.PI) : 1.32 + 0.045 * Math.sin(phase * 1.2)
    const lean = p.run
    r.put('ring', v3(0.03 * Math.sin(phase * 0.8) * up, high, -0.1 * p.hit - 0.05 * p.kick), turn((0.26 * lean - 0.3 * p.hit) * up + 0.25 * land, s * 1.6 * p.fall, (0.05 * Math.sin(phase) + 0.4 * p.hit * s) * up + s * 0.5 * land))
    const scan = Math.round(Math.sin(phase * 0.35) * 3) * 0.16 * (1 - +p.busy) * up
    r.hang('ball', 'ring', [0, 0, 0], turn(0.32 * up - 0.26 * lean * up - p.pitch + 0.7 * land, scan, 0))
    r.hang('gun', 'ring', [0, -0.2 + 0.08 * land, 0.05], turn(-p.pitch * up - 0.2 * lean + 0.2 + 0.5 * land, scan * 0.6, 0))
    for (let i = 0; i < 3; i++) {
      const a = Math.PI + (i * 2 * Math.PI) / 3
      r.hang('fan' + i, 'ring', [Math.sin(a) * 0.43, 0, Math.cos(a) * 0.43], turn(0, phase * 23 * up + i))
    }
  },
}

// It puts the others back together. Shoot it first.
const mender: Design = {
  tall: 1.4, muzzle: ['torch', [0, -0.24, 0]], coats: { trim: 0xc08a1e, glow: 0xffb62e },
  build(m) {
    m.on('body').put('paint', turned([[0, -0.13], [0.13, -0.12], [0.22, -0.04], [0.235, 0.03], [0.2, 0.1], [0.13, 0.12], [0, 0.12]], 18)).put('dark', bar(0.24, 0.035, 0.24, 18), [0, 0.0, 0]).put('trim', turned([[0.205, 0.095], [0.215, 0.1], [0.14, 0.135], [0.13, 0.12]], 18)).put('dark', bar(0.11, 0.06, 0.09), [0, 0.15, 0])
    // Three spare minds, for whoever needs one.
    for (let i = 0; i < 3; i++) mind(m, 0.045, 0.2, [Math.sin(Math.PI + (i - 1) * 0.8) * 0.13, 0.24, Math.cos(Math.PI + (i - 1) * 0.8) * 0.13])
    m.put('decal', mark(0.2, 0.05, [0, 2.92, 2, 0.5]), [0, -0.055, 0.2125], [0.66, 0, 0])
    m.on('head').put('paint', box(0.16, 0.1, 0.12, 0.022, [0.8, 0.8]), [0, 0.03, 0.02]).put('dark', box(0.05, 0.06, 0.08, 0.01), [0, -0.03, 0])
    for (const [x, y, k] of [[-0.035, 0.035, 0.022], [0.03, 0.045, 0.016], [0.032, 0.01, 0.011]]) lens(m, k, [x, y, 0.085], 0.04)
    for (const s of pair) {
      const n = s < 0 ? 'l' : 'r'
      m.on(n + 'up')
      joint(m, 0.045, 0.07, [0, 0, 0])
      m.put('trim', box(0.045, 0.32, 0.06, 0.012), [0, -0.17, 0])
      piston(m, 0.22, 0.013, [0, -0.15, 0.045])
      m.on(n + 'low')
      joint(m, 0.036, 0.065, [0, 0, 0])
      m.put('steel', box(0.036, 0.3, 0.045, 0.008), [0, -0.16, 0]).put('rubber', hose([[0.02, 0.0, -0.03], [0.03, -0.14, -0.045], [0.01, -0.3, -0.02]], 0.01))
    }
    m.on('torch').put('dark', bar(0.03, 0.12, 0.034), [0, -0.04, 0]).put('copper', bar(0.02, 0.1, 0.012, 10), [0, -0.14, 0], [Math.PI, 0, 0]).put('glow', ball(0.014, 1.6, 8), [0, -0.2, 0])
    m.on('claw').put('dark', bar(0.034, 0.07, 0.03), [0, -0.02, 0])
    for (let i = 0; i < 3; i++) m.put('steel', side([[0.0, 0], [0.05, -0.06], [0.02, -0.14], [0.03, -0.06], [-0.01, -0.02]], 0.02, 0.004), [0, -0.04, 0], [0, (i * 2 * Math.PI) / 3, 0])
    for (let i = 0; i < 4; i++) {
      m.on('a' + i)
      joint(m, 0.045, 0.08, [0, 0, 0])
      m.put('dark', box(0.045, 0.26, 0.055, 0.01), [0, -0.13, 0]).put('paint', side([[0, 0.02], [0.05, 0.0], [0.05, -0.18], [0.0, -0.22]], 0.075, 0.012))
      m.on('b' + i)
      joint(m, 0.036, 0.07, [0, 0, 0])
      m.put('steel', box(0.032, 0.42, 0.04, 0.008, [1.2, 1.5]), [0, -0.22, 0]).put('paint', box(0.05, 0.18, 0.024, 0.006), [0, -0.14, 0.024]).put('rubber', ball(0.03, 0.8, 10), [0, -0.44, 0])
    }
  },
  drive(r, p, phase) {
    const { down, side: s } = drop(p), still = 1 - p.run, long = 0.95, work = Math.max(p.healing, p.fireTime >= 0 ? Math.sin(Math.PI * p.fireTime) : 0)
    r.put('body', v3(0, mix(0.62 + 0.02 * bob(p, long, 2) + 0.012 * Math.sin(phase * 1.1) * still - 0.1 * work, 0.15, down), 0.06 * work - 0.1 * p.hit), turn(0.06 * p.run + 0.18 * work - 0.2 * p.hit + 0.1 * down, 0, 0.15 * s * p.hit + 0.35 * s * down))
    r.hang('head', 'body', [0, 0.03, 0.24], turn(0.15 + 0.2 * work + 0.5 * down, 0.3 * Math.sin(phase * 0.7) * still * (1 - work) * (1 - down), 0.25 * Math.sin(phase * 0.43) * still * (1 - down)))
    for (const k of pair) {
      const n = k < 0 ? 'l' : 'r', fuss = still * (1 - down), limp = smooth((p.fall - 0.2) / 0.5)
      const to = v3(k * 0.2 + 0.04 * Math.sin(phase * 1.7 + k) * fuss - k * 0.12 * work, 0.72 + 0.06 * Math.sin(phase * 1.3 + k * 2) * fuss - 0.12 * work, 0.42 + 0.22 * work + 0.03 * Math.sin(phase * 5) * work).lerp(v3(k * 0.42, 0.08, 0.36 - 0.1 * k), limp)
      const end = r.limb(n + 'up', n + 'low', r.point('body', [k * 0.19, 0.1, 0.08]), to, 0.34, 0.32, v3(k * 0.7, 1, -0.4))
      r.put(k > 0 ? 'torch' : 'claw', end, turn(-0.9 - 0.5 * work + 1.2 * limp, k * -0.25, 0))
    }
    for (let i = 0; i < 4; i++) {
      const k = i % 2 ? 1 : -1, z = i < 2 ? 1 : -1, step = tread(p, i === 0 || i === 3 ? 0 : 0.5, long, 0.12, 0.56), out = v3(k * 0.75, 0, z * 0.66)
      r.limb('a' + i, 'b' + i, r.point('body', [out.x * 0.24, -0.05, out.z * 0.24]), v3(out.x * mix(0.56, 0.62, down), 0.03 + step.y, out.z * mix(0.56, 0.62, down) + step.z), 0.27, 0.45, out.clone().multiplyScalar(0.7).setY(1))
    }
  },
}

// What they send when they've stopped caring about the building.
const colossus: Design = {
  tall: 3.0, muzzle: ['gun', [0, 0.02, 0.98]], coats: { paint: 0x54585e, trim: 0x8c1f14 },
  build(m) {
    m.on('hull').put('paint', side([[-0.52, -0.04], [-0.56, 0.16], [-0.38, 0.32], [0.3, 0.34], [0.54, 0.18], [0.58, 0.02], [0.4, -0.12], [-0.36, -0.12]], 0.62, 0.045)).put('dark', box(0.72, 0.12, 0.66, 0.025), [0, -0.05, 0]).put('trim', box(0.63, 0.05, 0.74, 0.012), [0, 0.1, -0.02])
      .put('paint', side([[0.3, 0.3], [0.52, 0.2], [0.62, 0.02], [0.5, -0.08], [0.36, 0.06]], 0.36, 0.025)).put('steel', turned([[0.2, 0], [0.27, 0], [0.27, 0.05], [0.2, 0.07]], 20), [0, 0.33, -0.02])
    vents(m, 6, 0.4, 0.036, [0, 0.0, -0.55], -0.5)
    for (const s of pair) m.put('glow', box(0.1, 0.022, 0.014, 0.004), [s * 0.09, 0.1, 0.602], [-0.45, 0, 0]).put('decal', mark(0.24, 0.24, [s > 0 ? 3 : 0, 0, 1, 1]), [s * 0.312, 0.13, 0.12], [0, (s * Math.PI) / 2, 0]), m.put('steel', hose([[s * 0.24, 0.24, -0.4], [s * 0.36, 0.2, -0.5], [s * 0.34, 0.0, -0.46], [s * 0.2, -0.1, -0.3]], 0.026))
    m.on('turret').put('paint', side([[-0.36, 0.02], [-0.38, 0.2], [-0.26, 0.36], [0.08, 0.38], [0.3, 0.24], [0.34, 0.04]], 0.46, 0.035)).put('dark', bar(0.24, 0.06, 0.24, 20), [0, 0, 0])
    // The minds it runs on, stacked where a gunner would be.
    for (const [x, z] of [[-0.1, -0.12], [0.1, -0.12], [0, 0.04]]) mind(m, 0.07, 0.24, [x, 0.44, z])
    m.put('dark', turned([[0.24, 0], [0.26, 0], [0.26, 0.03], [0.24, 0.03]], 6), [0, 0.56, -0.06])
    for (let i = 0; i < 6; i++) m.put('dark', bar(0.012, 0.24, 0.012, 6, 0.002), [Math.sin((i * Math.PI) / 3) * 0.245, 0.46, -0.06 + Math.cos((i * Math.PI) / 3) * 0.245])
    lens(m, 0.04, [0.14, 0.17, 0.33], 0.07), lens(m, 0.022, [0.14, 0.26, 0.29], 0.05)
    // Missiles on one shoulder, a searchlight's worth of aerials on the other.
    m.on('rack').put('paint', box(0.24, 0.26, 0.42, 0.025)).put('trim', box(0.246, 0.04, 0.3, 0.008), [0, 0.06, -0.02]).put('dark', box(0.2, 0.22, 0.04, 0.012), [0, 0, 0.2])
    for (const x of [-0.055, 0.055]) for (const y of [-0.065, 0, 0.065]) m.put('steel', cup(0.028, 0.05, 0.006, 0.04), [x, y, 0.225], [Math.PI / 2, 0, 0]).put('hazard', ball(0.018, 1.4, 8, 0), [x, y, 0.21], [Math.PI / 2, 0, 0])
    m.put('decal', mark(0.2, 0.1, [2, 1, 2, 0.5]), [-0.1215, -0.04, 0], [0, -Math.PI / 2, 0])
    m.on('turret')
    for (const [x, h] of [[0.2, 0.5], [0.25, 0.34]]) m.put('dark', bar(0.007, h, 0.003, 6, 0.001), [x, 0.3 + h / 2, -0.28], [-0.1, 0, -0.08])
    m.on('gun').put('dark', box(0.26, 0.17, 0.2, 0.025), [0, 0.02, 0.02])
    for (const s of pair) cannon(m, 0.055, 0.82, [s * 0.075, 0.02, 0.08], 0.45)
    m.put('trim', box(0.24, 0.03, 0.18, 0.008), [0, 0.105, 0.26])
    for (let i = 0; i < 4; i++) {
      m.on('a' + i)
      joint(m, 0.12, 0.2, [0, 0, 0])
      m.put('dark', box(0.13, 0.56, 0.15, 0.025), [0, -0.28, 0]).put('paint', side([[-0.02, 0.1], [0.12, 0.1], [0.18, -0.1], [0.15, -0.44], [0.02, -0.5]], 0.21, 0.03)).put('hazard', box(0.214, 0.035, 0.09, 0.006), [0, -0.38, 0.115])
      piston(m, 0.42, 0.034, [0, -0.28, -0.11])
      m.on('b' + i)
      joint(m, 0.1, 0.23, [0, 0, 0])
      m.put('dark', box(0.11, 0.78, 0.13, 0.022, [1.1, 1.3]), [0, -0.4, 0]).put('paint', side([[0.0, 0.13], [0.13, 0.1], [0.17, -0.16], [0.11, -0.6], [0.02, -0.64]], 0.2, 0.03)).put('trim', box(0.205, 0.05, 0.08, 0.008), [0, -0.46, 0.09])
      for (const k of pair) piston(m, 0.4, 0.024, [k * 0.055, -0.36, -0.1])
      m.on('c' + i).put('steel', bar(0.09, 0.07, 0.06, 12), [0, 0.09, 0]).put('dark', turned([[0, 0], [0.2, 0], [0.21, 0.02], [0.17, 0.055], [0.08, 0.075], [0, 0.075]], 12))
      for (let k = 0; k < 4; k++) m.put('steel', box(0.06, 0.04, 0.1, 0.01, [0.8, 0.5]), [Math.sin(k * 1.5708 + 0.785) * 0.2, 0.02, Math.cos(k * 1.5708 + 0.785) * 0.2], [0, k * 1.5708 + 0.785, 0])
    }
  },
  drive(r, p, phase) {
    const { down, side: s, jolt } = drop(p), still = 1 - p.run, long = 1.5
    r.put('hull', v3(0, mix(1.22 + 0.03 * bob(p, long, 2) + 0.012 * Math.sin(phase * 0.7) * still, 0.24, down) + 0.06 * jolt, -0.08 * p.kick - 0.06 * p.hit), turn(0.03 * p.run - 0.05 * p.kick - 0.06 * p.hit + 0.12 * down, 0, 0.03 * Math.sin((2 * Math.PI * p.stride) / long) * p.run + 0.16 * s * down))
    const scan = 0.35 * Math.sin(phase * 0.22) * still * (1 - +p.busy) * (1 - down)
    r.hang('turret', 'hull', [0, 0.37, -0.02], turn(0.16 * down, scan + 0.4 * s * down, 0.1 * s * down))
    r.hang('gun', 'turret', [0, 0.14, 0.32 - 0.12 * p.kick], turn(-p.pitch - 0.05 * p.kick + 0.05 * still + 0.32 * down, 0, 0))
    r.hang('rack', 'turret', [-0.36, 0.26, -0.02], turn(-0.22 + 0.4 * down, 0, 0.1 * down))
    for (let i = 0; i < 4; i++) {
      const k = i % 2 ? 1 : -1, z = i < 2 ? 1 : -1, step = tread(p, [0, 0.5, 0.75, 0.25][i], long, 0.24, 0.68), out = v3(k * 0.72, 0, z * 0.7)
      const to = v3(out.x * mix(0.82, 1.0, down), step.y, out.z * mix(0.82, 1.0, down) + step.z)
      const end = r.limb('a' + i, 'b' + i, r.point('hull', [k * 0.35, 0.0, z * 0.32]), to.clone().setY(to.y + 0.09), 0.55, 0.92, out.clone().multiplyScalar(0.75).setY(1))
      r.put('c' + i, end.setY(end.y - 0.09), turn(-0.25 * step.up, Math.atan2(out.x, out.z)))
    }
  },
}

export const robots: Record<RobotKind, Design> = { tick, picket, hound, eye, longarm, rampart, mender, walker, colossus }
// Which machine a role in the rules is.
export const robotFor: Record<string, RobotKind> = { Hunter: 'hound', Sentinel: 'eye', Titan: 'walker', Tick: 'tick', Picket: 'picket', Longarm: 'longarm', Rampart: 'rampart', Mender: 'mender', Colossus: 'colossus' }

const idle = { x: 0, y: 0, z: 0, angle: 0, pitch: 0, lean: 0, reloadTime: -1, wind: 0, swing: 0, recoilSide: 0, flinch: 0, lunge: 0, gait: 0, kick: 0, hit: 0, healing: 0, alive: true, fall: 0, busy: false, walking: false, style: 0, stride: 0, run: 0, crouch: 0, fireTime: -1, shot: { aim: 0, kick: 0, bolt: 0, charge: 0 }, stowed: false } as unknown as Pose
const made = new Map<RobotKind, Blueprint>()
export function blueprint(kind: RobotKind) {
  let b = made.get(kind)
  if (!b) {
    const m = new Maker(robots[kind].coats), rig = new Rig()
    robots[kind].build(m)
    robots[kind].drive(rig, idle, 0)
    made.set(kind, (b = m.finish((n) => new T.Matrix4().compose(rig.seats[n].at, rig.seats[n].q, v3(1, 1, 1)))))
  }
  return b
}

const ours = new T.Color(0x7fd6ff), theirs = new T.Color(0xff4326)
export function robot(kind: RobotKind, own: () => boolean, share: { fill: { value: number }; outline: { value: number } }) {
  const design = robots[kind], { geometry, names } = blueprint(kind), rig = new Rig(), side = { value: theirs.clone() }
  const { mat, look } = plating({ ...share, side }), holder = new T.Group(), muzzle = new T.Object3D()
  rig.look = look
  const bones = names.map(() => new T.Bone()), mesh = new T.SkinnedMesh(geometry, mat)
  mesh.add(...bones)
  mesh.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4())
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  bones[names.indexOf(design.muzzle[0])].add(muzzle)
  muzzle.position.set(...design.muzzle[1])
  holder.add(mesh)
  return {
    holder, whole: true, tall: design.tall,
    animate(p: Pose, phase: number) {
      side.value.copy(own() ? ours : theirs)
      // The light goes out of it a bit at a time.
      look.power.value = p.fall > 0 ? Math.max(0, 1 - p.fall * 1.6) * (0.4 + 0.6 * +(Math.sin(p.fall * 70) > 0)) : 1 + 0.5 * p.hit
      look.heatOf.value = p.fall > 0 ? 0.6 * smooth(p.fall * 3) * (1 - 0.8 * p.fall) : 0.5 * p.kick
      design.drive(rig, p, phase)
      names.forEach((n, i) => {
        const s = rig.seats[n]
        bones[i].position.copy(s.at)
        bones[i].quaternion.copy(s.q)
      })
      return muzzle
    },
    land: undefined,
  }
}
