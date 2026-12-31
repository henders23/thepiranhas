import * as T from 'three'
import { smooth } from './soldierMotion.ts'
import { ball, bar, box, cup, front, hose, Maker, mark, plating, side, turned, type Blueprint, type Kind, type Look, type P3 } from './mech.ts'
import type { pose } from './playback.ts'

// The Concord's machines. Each has somebody in it: the lit cell is where they keep the mind.
// `build` cuts the parts, one bone to each part that moves. `drive` stands it up for one moment of one pose, and
// works from nothing but the pose, so a skipped or replayed turn always looks the same.
type Pose = ReturnType<typeof pose>
type Seat = { at: T.Vector3; q: T.Quaternion }
export type RobotKind = 'tick' | 'picket' | 'hound' | 'eye' | 'lancer' | 'rampart' | 'mender' | 'walker' | 'colossus'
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

// Two backward legs and a trunk: the Picket's and the Walker's.
type Stride = { hip: P3; thigh: number; shin: number; shank: number; long: number; lift: number; wide: number; lean: number }
function stand(r: Rig, p: Pose, s: number, k: Stride, down: number, slide: number) {
  const n = s < 0 ? 'l' : 'r', step = tread(p, s < 0 ? 0 : 0.5, k.long, k.lift, 0.58)
  const from = r.point('hips', [s * k.hip[0], k.hip[1], k.hip[2]])
  const toe = v3(s * (k.wide + 0.08 * down), step.y + 0.02 * down, step.z + (1 - p.run) * s * 0.07 * k.long + slide * down)
  const tilt = k.lean + 0.5 * step.up + 0.6 * down, ankle = toe.clone().add(v3(0, Math.cos(tilt) * k.shank, -Math.sin(tilt) * k.shank))
  const end = r.limb(n + 'thigh', n + 'shin', from, ankle, k.thigh, k.shin, v3(s * 0.12, 0.1, 1))
  const foot = end.clone().add(v3(0, -Math.cos(tilt) * k.shank, Math.sin(tilt) * k.shank))
  r.strut(n + 'shank', end, foot, v3(0, 0, 1))
  r.put(n + 'foot', foot, turn(0.35 * step.up - 0.2 * down, s * 0.08))
}
const legs: Stride = { hip: [0.13, 0, 0], thigh: 0.36, shin: 0.36, shank: 0.24, long: 1.15, lift: 0.17, wide: 0.15, lean: 0.42 }
// The line soldier. As cheap as they could make it, and there's a lot of them.
const picket: Design = {
  tall: 1.78, muzzle: ['gun', [0, -0.02, 0.62]],
  build(m) {
    m.on('hips').put('dark', box(0.2, 0.1, 0.15, 0.02), [0, 0.02, 0]).put('paint', front([[-0.1, 0.05], [0.1, 0.05], [0.07, -0.1], [0, -0.14], [-0.07, -0.1]], 0.04), [0, 0, 0.085]).put('paint', box(0.16, 0.11, 0.04, 0.012), [0, 0.0, -0.09], [0.15, 0, 0])
    for (const s of pair) joint(m, 0.055, 0.07, [s * 0.13, 0, 0])
    m.put('rubber', bar(0.055, 0.2, 0.065, 12), [0, 0.14, -0.01])
    for (let i = 0; i < 3; i++) m.put('steel', bar(0.075, 0.018, 0.075, 12, 0.004), [0, 0.09 + i * 0.05, -0.01])
    m.on('chest')
      .put('paint', side([[-0.12, 0.06], [-0.14, 0.3], [-0.04, 0.37], [0.09, 0.34], [0.165, 0.22], [0.12, 0.04], [0.02, 0.0]], 0.27, 0.025))
      .put('paint', side([[0.05, 0.3], [0.13, 0.3], [0.185, 0.21], [0.14, 0.09], [0.08, 0.1]], 0.15, 0.015)).put('trim', box(0.275, 0.035, 0.18, 0.008), [0, 0.105, 0.01])
      .put('dark', box(0.17, 0.22, 0.09, 0.02, [0.85, 0.8]), [0, 0.2, -0.17]).put('dark', bar(0.05, 0.36, 0.05), [0, 0.3, -0.01], [0, 0, Math.PI / 2])
    mind(m, 0.045, 0.16, [0, 0.21, -0.225])
    vents(m, 4, 0.09, 0.024, [-0.07, 0.03, 0.115])
    m.put('decal', mark(0.075, 0.075, [1, 0, 1, 1]), [0.075, 0.245, 0.173], [-0.15, 0, 0]).put('steel', hose([[0.08, 0.1, -0.14], [0.13, 0.02, -0.13], [0.09, -0.07, -0.08]], 0.013)).put('steel', hose([[-0.08, 0.1, -0.14], [-0.13, 0.02, -0.13], [-0.09, -0.07, -0.08]], 0.013))
    m.put('dark', bar(0.005, 0.26, 0.003, 6, 0.001), [-0.075, 0.42, -0.16], [-0.12, 0, 0])
    m.on('head').put('dark', bar(0.04, 0.08, 0.035), [0, 0.0, 0])
      .put('paint', side([[-0.1, 0.05], [-0.09, 0.15], [-0.02, 0.185], [0.08, 0.165], [0.125, 0.1], [0.115, 0.075], [0.0, 0.07]], 0.125, 0.018)).put('dark', side([[-0.07, 0.04], [-0.06, 0.09], [0.105, 0.085], [0.09, 0.03], [0.03, 0.01]], 0.105, 0.012))
      .put('glow', box(0.092, 0.014, 0.012, 0.003), [0, 0.072, 0.108]).put('steel', box(0.02, 0.07, 0.07, 0.006), [0.072, 0.11, -0.01]).put('dark', cup(0.02, 0.05, 0.006), [0.075, 0.12, 0.05], [Math.PI / 2, 0, 0])
    for (const s of pair) {
      const n = s < 0 ? 'l' : 'r'
      m.on(n + 'arm')
      joint(m, 0.05, 0.08, [0, 0, 0])
      m.put('paint', side([[-0.085, -0.09], [-0.09, 0.05], [-0.03, 0.09], [0.05, 0.085], [0.095, 0.02], [0.08, -0.09]], 0.075, 0.018), [s * 0.055, 0, 0]).put('trim', box(0.012, 0.03, 0.14, 0.004), [s * 0.094, -0.055, 0])
      m.put('dark', box(0.05, 0.22, 0.055, 0.012), [0, -0.13, 0])
      piston(m, 0.17, 0.014, [0, -0.1, -0.045])
      if (s > 0) m.put('decal', mark(0.09, 0.09, [0, 0, 1, 1]), [s * 0.0945, 0.01, 0], [0, Math.PI / 2, 0])
      m.on(n + 'fore')
      joint(m, 0.04, 0.065, [0, 0, 0])
      m.put('paint', box(0.075, 0.17, 0.085, 0.016, [1.15, 1.1]), [0, -0.11, 0]).put('dark', bar(0.028, 0.07, 0.03, 10), [0, -0.22, 0])
      m.put('steel', box(0.05, 0.05, 0.035, 0.008), [0, -0.265, 0])
      for (const f of [-0.017, 0, 0.017]) m.put('dark', box(0.012, 0.06, 0.018, 0.003), [f, -0.3, 0.014], [-0.5, 0, 0])
      m.on(n + 'thigh')
      m.put('dark', box(0.065, 0.32, 0.075, 0.014), [0, -0.17, 0]).put('paint', side([[-0.02, -0.04], [0.06, -0.02], [0.085, -0.14], [0.06, -0.27], [0.0, -0.3]], 0.1, 0.016)).put('trim', box(0.104, 0.02, 0.05, 0.004), [0, -0.235, 0.045])
      piston(m, 0.24, 0.016, [0, -0.17, -0.055])
      m.on(n + 'shin')
      joint(m, 0.046, 0.1, [0, 0, 0])
      m.put('dark', box(0.05, 0.32, 0.055, 0.012), [0, -0.18, 0]).put('paint', side([[0.01, 0.05], [0.065, 0.03], [0.07, -0.1], [0.045, -0.25], [0.0, -0.26]], 0.085, 0.014))
      piston(m, 0.2, 0.012, [0, -0.17, -0.045])
      m.on(n + 'shank')
      joint(m, 0.036, 0.085, [0, 0, 0])
      m.put('steel', box(0.045, 0.23, 0.05, 0.01, [1.2, 1.3]), [0, -0.12, 0]).put('paint', box(0.06, 0.12, 0.02, 0.006), [0, -0.09, 0.034])
      m.on(n + 'foot').put('dark', side([[-0.07, 0.0], [-0.06, 0.045], [0.02, 0.06], [0.14, 0.02], [0.15, 0]], 0.09, 0.01)).put('rubber', box(0.095, 0.014, 0.2, 0.004), [0, 0.004, 0.035]).put('steel', box(0.03, 0.02, 0.07, 0.005), [0, 0.012, -0.09])
    }
    m.on('gun').put('dark', side([[-0.18, -0.03], [-0.18, 0.04], [0.02, 0.06], [0.22, 0.045], [0.24, -0.01], [0.05, -0.05]], 0.055, 0.01)).put('trim', box(0.062, 0.035, 0.16, 0.006), [0, 0.01, 0.06]).put('steel', box(0.03, 0.13, 0.05, 0.008), [0, -0.1, 0.03], [0.15, 0, 0]).put('dark', box(0.028, 0.09, 0.035, 0.006), [0, -0.075, -0.08], [-0.25, 0, 0])
      .put('dark', box(0.03, 0.035, 0.1, 0.006), [0, 0.075, 0.0]).put('glow', bar(0.009, 0.006, 0.009, 8, 0.001), [0, 0.08, 0.053], [Math.PI / 2, 0, 0])
    cannon(m, 0.024, 0.36, [0, 0.005, 0.22], 0.5)
  },
  drive(r, p, phase) {
    const { down, side: s, jolt } = drop(p), still = 1 - p.run, aim = p.shot.aim || (p.fireTime >= 0 ? smooth(p.fireTime / 0.24) * (1 - smooth((p.fireTime - 0.76) / 0.24)) : 0)
    const high = mix(0.83 - 0.02 * p.run + 0.025 * bob(p, legs.long) + 0.006 * Math.sin(phase * 1.3) * still - 0.22 * p.crouch, 0.13, down)
    r.put('hips', v3(0.02 * Math.sin((2 * Math.PI * p.stride) / legs.long) * p.run, high, -0.1 * p.hit - 0.34 * down), turn(0.1 * p.run - 1.25 * down, 0.1 * Math.sin((2 * Math.PI * p.stride) / legs.long) * p.run + s * 0.4 * down, 0.2 * s * down + 0.12 * s * jolt))
    r.hang('chest', 'hips', [0, 0.22, -0.01], turn(0.1 * p.run + 0.06 * p.crouch - 0.4 * p.hit - 0.05 * p.kick + 0.3 * p.lunge - 0.1 * down, -0.22 * aim - 0.16 * Math.sin((2 * Math.PI * p.stride) / legs.long) * p.run + 0.3 * s * p.hit, 0))
    // It looks about in jerks, not like a person would.
    const glance = Math.round(Math.sin(phase * 0.31) * 2) * 0.22 * still * (1 - aim) * (1 - down)
    r.hang('head', 'chest', [0, 0.38, 0.01], turn(-0.05 * p.run + 0.4 * down - 0.2 * p.hit, glance + 0.22 * aim, 0.35 * s * down))
    for (const k of pair) stand(r, p, k, legs, down, 0.42 - 0.1 * k)
    // Both hands to the gun, and the gun to the shoulder.
    const lower = (1 - aim) * (1 - 0.35 * p.run)
    r.hang('gun', 'chest', [0.1 - 0.02 * aim, 0.2 - 0.1 * lower - 0.35 * down, 0.2 - 0.05 * p.kick + 0.2 * p.lunge], turn(0.45 * lower - p.pitch - 0.05 * p.kick - 0.1 * p.run + 0.5 * down, (-0.55 * lower + 0.22 * aim) * (1 - down) - 0.9 * down, 0.2 * lower))
    for (const k of pair) {
      const n = k < 0 ? 'l' : 'r', from = r.point('chest', [k * 0.205, 0.285, -0.01]), limp = smooth((p.fall - 0.25) / 0.4)
      const hand = r.point('gun', k > 0 ? [0.0, -0.05, -0.08] : [-0.02, -0.03, 0.15]).lerp(v3(k * (0.45 + 0.1 * p.style), 0.06, -0.62 + 0.3 * k), k < 0 ? limp : limp * 0.3)
      r.limb(n + 'arm', n + 'fore', from, hand, 0.25, 0.3, v3(k * 0.9, -0.7, -0.5))
    }
  },
}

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

// Three long legs and a longer gun.
const lancer: Design = {
  tall: 2.1, muzzle: ['gun', [0, 0.02, 1.08]], coats: { paint: 0x8f8d7c, trim: 0x6a2f86, glow: 0xc45cff },
  build(m) {
    m.on('hub').put('dark', bar(0.13, 0.09, 0.11, 16)).put('paint', turned([[0, -0.1], [0.08, -0.09], [0.15, -0.05], [0.15, -0.03], [0, -0.03]], 16)).put('steel', bar(0.075, 0.1, 0.07), [0, 0.08, 0])
    m.on('gun').put('paint', side([[-0.3, -0.05], [-0.34, 0.05], [-0.2, 0.13], [0.05, 0.12], [0.2, 0.06], [0.22, -0.03], [0.05, -0.09], [-0.18, -0.09]], 0.15, 0.022)).put('trim', side([[-0.26, 0.08], [-0.19, 0.142], [0.04, 0.132], [0.12, 0.09], [0.0, 0.07]], 0.08, 0.01)).put('dark', box(0.19, 0.08, 0.16, 0.02), [0, -0.05, -0.05])
    mind(m, 0.05, 0.17, [0, 0.03, -0.38], [Math.PI / 2, 0, 0])
    // Two rails, and the coils that make them worth having.
    for (const s of pair) m.put('steel', box(0.018, 0.045, 0.86, 0.005), [s * 0.028, 0.02, 0.62]).put('paint', side([[0.15, -0.03], [0.16, 0.07], [0.42, 0.055], [0.46, 0.0], [0.4, -0.02]], 0.014, 0.004), [s * 0.05, 0, 0])
    for (let i = 0; i < 7; i++) m.put('copper', turned([[0.034, -0.014], [0.052, -0.014], [0.052, 0.014], [0.034, 0.014]], 10), [0, 0.02, 0.5 + i * 0.075], [Math.PI / 2, 0, 0])
    m.put('dark', box(0.085, 0.07, 0.06, 0.012), [0, 0.02, 1.04]).put('glow', box(0.016, 0.02, 0.8, 0.003), [0, 0.02, 0.6])
    m.put('dark', bar(0.035, 0.26, 0.035, 12), [0, 0.185, 0.02], [Math.PI / 2, 0, 0]).put('steel', box(0.03, 0.05, 0.05, 0.006), [0, 0.145, 0.0])
    lens(m, 0.028, [0, 0.185, 0.15], 0.05)
    m.put('decal', mark(0.2, 0.1, [2, 1, 2, 0.5]), [0.0765, 0.02, -0.08], [0, Math.PI / 2, 0]).put('decal', mark(0.09, 0.09, [3, 0, 1, 1]), [-0.0765, 0.03, -0.08], [0, -Math.PI / 2, 0])
    for (let i = 0; i < 3; i++) {
      m.on('a' + i)
      joint(m, 0.05, 0.08, [0, 0, 0])
      m.put('dark', box(0.045, 0.5, 0.055, 0.01), [0, -0.25, 0]).put('paint', side([[0.0, -0.02], [0.05, -0.04], [0.055, -0.3], [0.03, -0.42], [0.0, -0.42]], 0.07, 0.012))
      piston(m, 0.3, 0.014, [0, -0.2, -0.042])
      m.on('b' + i)
      joint(m, 0.042, 0.075, [0, 0, 0])
      m.put('steel', box(0.034, 0.74, 0.042, 0.008, [1.25, 1.4]), [0, -0.38, 0]).put('paint', box(0.055, 0.3, 0.03, 0.008, [1.15, 1]), [0, -0.2, 0.026]).put('trim', box(0.058, 0.03, 0.033, 0.005), [0, -0.33, 0.026])
      m.put('dark', turned([[0, -0.86], [0.022, -0.79], [0.03, -0.72], [0, -0.71]], 8))
    }
  },
  drive(r, p, phase) {
    const { down, side: s } = drop(p), still = 1 - p.run, long = 1.3
    const high = mix(1.32 + 0.03 * bob(p, long, 3) + 0.01 * Math.sin(phase) * still - 0.3 * p.crouch - 0.04 * p.kick, 0.17, down)
    r.put('hub', v3(0, high, -0.06 * p.kick - 0.12 * p.hit), turn(0.05 * p.run - 0.12 * p.hit + 0.15 * down, 0, 0.12 * s * p.hit + 0.3 * s * down))
    const scan = 0.28 * Math.sin(phase * 0.28) * still * (1 - +p.busy) * (1 - down)
    r.hang('gun', 'hub', [0, 0.17, 0.0], turn((0.1 * still + 0.12 * p.run) * (1 - +(p.fireTime >= 0)) - p.pitch - 0.09 * p.kick + 0.12 * down, scan + 0.5 * s * down, 0.45 * s * down))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3, step = tread(p, i / 3, long, 0.2, 0.62), out = v3(Math.sin(a), 0, Math.cos(a)), splay = mix(0.46, 0.72, down)
      const to = v3(out.x * splay, step.y, out.z * splay * 0.95 + step.z)
      r.limb('a' + i, 'b' + i, r.point('hub', [out.x * 0.12, -0.02, out.z * 0.12]), to, 0.5, 0.86, out.clone().multiplyScalar(0.8).setY(0.9))
    }
    // It has to charge, and you can see it do it.
    if (r.look && p.fireTime >= 0) r.look.power.value *= 1 + 2.4 * smooth(p.fireTime / 0.29) * (1 - smooth((p.fireTime - 0.29) / 0.2))
  },
}

// Cover that drives itself about.
const rampart: Design = {
  tall: 1.45, muzzle: ['head', [0.16, 0.04, 0.42]], coats: { glow: 0xff7a1c },
  build(m) {
    m.on('hull').put('paint', side([[-0.34, 0.0], [-0.36, 0.18], [-0.24, 0.32], [0.16, 0.34], [0.34, 0.2], [0.34, 0.04], [0.26, -0.04], [-0.28, -0.04]], 0.44, 0.03)).put('dark', box(0.5, 0.08, 0.5, 0.015), [0, 0.02, 0]).put('steel', box(0.3, 0.05, 0.2, 0.01), [0, 0.34, -0.12])
    vents(m, 5, 0.28, 0.034, [0, 0.07, -0.36], -0.5)
    for (const s of pair) mind(m, 0.05, 0.18, [s * 0.12, 0.4, -0.2])
    m.put('decal', mark(0.34, 0.085, [0, 1.25, 2, 0.5]), [0, 0.28, 0.2505], [-0.86, 0, 0])
    for (const s of pair) {
      m.on('hull').put('tread', side([[-0.4, 0.02], [-0.42, 0.12], [-0.32, 0.22], [0.32, 0.22], [0.44, 0.13], [0.4, 0.01], [0.28, -0.14], [-0.28, -0.14]], 0.15, 0.012), [s * 0.34, 0, 0]).put('paint', side([[-0.36, 0.2], [-0.32, 0.27], [0.32, 0.27], [0.43, 0.18], [0.4, 0.14], [0.28, 0.22], [-0.3, 0.22]], 0.18, 0.01), [s * 0.34, 0, 0])
      m.put('steel', side([[-0.26, -0.08], [-0.34, 0.08], [-0.28, 0.17], [0.28, 0.17], [0.36, 0.1], [0.27, -0.08]], 0.012, 0.004), [s * 0.421, 0, 0])
      for (let i = 0; i < 4; i++) m.on(`w${s}${i}`).put('dark', bar(0.075, 0.03, 0.075, 14), [0, 0, 0], [0, 0, Math.PI / 2]).put('steel', bar(0.035, 0.045, 0.03, 6), [s * 0.004, 0, 0], [0, 0, Math.PI / 2]).put('steel', box(0.036, 0.012, 0.11, 0.002), [s * 0.002, 0, 0])
      // The slab, and the arm that carries it.
      const n = s < 0 ? 'l' : 'r'
      m.on(n + 'arm').put('dark', box(0.07, 0.07, 0.36, 0.015), [0, 0, 0.17])
      joint(m, 0.065, 0.09, [0, 0, 0])
      m.put('chrome', bar(0.018, 0.28, 0.018, 8, 0.003), [0, 0.06, 0.16], [Math.PI / 2, 0, 0])
      m.on(n + 'slab').put('paint', front([[-0.2, -0.46], [0.2, -0.46], [0.22, 0.24], [s * 0.22, 0.5], [s * -0.1, 0.56], [-0.22, 0.24]].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])) as [number, number][], 0.055, 0.022))
        .put('steel', front([[-0.15, -0.38], [0.15, -0.38], [0.15, 0.04], [-0.15, 0.04]], 0.03, 0.01), [0, 0, 0.035]).put('trim', box(0.4, 0.05, 0.02, 0.006), [0, 0.12, 0.03]).put('dark', box(0.3, 0.7, 0.03, 0.008), [0, -0.03, -0.035]).put('glow', box(0.012, 0.8, 0.02, 0.003), [s * -0.215, -0.06, 0.012])
        .put('decal', mark(0.17, 0.17, [0, 0, 1, 1]), [0, 0.285, 0.0285])
      bolts(m, 0.018, [[-0.12, -0.34, 0.053], [0.12, -0.34, 0.053], [-0.12, 0, 0.053], [0.12, 0, 0.053]])
      m.put('hazard', box(0.4, 0.035, 0.062, 0.008), [0, -0.43, 0])
    }
    m.on('head').put('dark', bar(0.09, 0.08, 0.08), [0, -0.05, 0]).put('paint', side([[-0.14, 0.0], [-0.12, 0.12], [0.04, 0.15], [0.16, 0.09], [0.17, 0.0]], 0.22, 0.02)).put('glow', box(0.13, 0.018, 0.012, 0.003), [-0.02, 0.07, 0.168]).put('dark', box(0.07, 0.08, 0.2, 0.012), [0.16, 0.04, 0.03])
    cannon(m, 0.026, 0.28, [0.16, 0.04, 0.12], 0.5)
  },
  drive(r, p, phase) {
    const { down, side: s, jolt } = drop(p), still = 1 - p.run
    r.put('hull', v3(0, 0.155 + 0.05 * jolt + 0.004 * Math.sin(p.stride * 60) * p.run, -0.05 * p.kick - 0.05 * p.hit), turn(-0.05 * p.run + 0.03 * p.kick - 0.08 * p.hit + 0.05 * down, 0, 0.12 * s * down))
    r.hang('head', 'hull', [0, 0.42, 0.02], turn(-p.pitch + 0.45 * down, 0.25 * Math.sin(phase * 0.33) * still * (1 - +p.busy) * (1 - down) + 0.5 * s * down, 0.2 * s * down))
    for (const k of pair) {
      const n = k < 0 ? 'l' : 'r', open = p.fireTime >= 0 ? smooth(p.fireTime / 0.2) * (1 - smooth((p.fireTime - 0.75) / 0.25)) : 0
      r.hang(n + 'arm', 'hull', [k * 0.24, 0.2, 0.22], turn(0.1 * p.run + 0.45 * down, k * (0.12 + 0.35 * open), 0))
      r.hang(n + 'slab', n + 'arm', [0, 0.17 - 0.12 * down, 0.36], turn(-0.1 * p.run - 0.3 * p.hit + (k === s ? 1.0 : 0.3) * down, k * (0.16 + 0.2 * open), k * 0.12 * down))
      for (let i = 0; i < 4; i++) r.hang(`w${k}${i}`, 'hull', [k * 0.418, -0.03 + (i % 3 ? 0 : 0.045), -0.27 + i * 0.18], turn(p.stride * 11, 0, 0))
    }
    if (r.look) r.look.roll.value = p.stride * 4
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

// The one you hear before you see.
const big: Stride = { hip: [0.25, 0, 0], thigh: 0.48, shin: 0.5, shank: 0.34, long: 1.5, lift: 0.24, wide: 0.31, lean: 0.4 }
const walker: Design = {
  tall: 2.45, muzzle: ['rgun', [0, 0, 0.62]],
  build(m) {
    m.on('hips').put('dark', box(0.36, 0.17, 0.28, 0.03)).put('paint', front([[-0.14, 0.08], [0.14, 0.08], [0.1, -0.12], [0, -0.18], [-0.1, -0.12]], 0.05, 0.02), [0, 0, 0.16]).put('steel', bar(0.14, 0.12, 0.14, 16), [0, 0.13, 0])
    for (const s of pair) joint(m, 0.1, 0.13, [s * 0.24, 0, 0])
    m.on('hull').put('paint', side([[-0.36, 0.06], [-0.38, 0.32], [-0.24, 0.46], [0.08, 0.48], [0.34, 0.36], [0.46, 0.2], [0.4, 0.06], [0.2, -0.02], [-0.2, -0.02]], 0.46, 0.04)).put('paint', side([[0.1, 0.48], [0.36, 0.37], [0.49, 0.2], [0.42, 0.1], [0.3, 0.14], [0.1, 0.36]], 0.3, 0.025)).put('trim', box(0.47, 0.06, 0.5, 0.012), [0, 0.1, -0.02])
      .put('dark', side([[0.24, 0.09], [0.4, 0.17], [0.48, 0.13], [0.42, 0.04], [0.24, 0.0]], 0.22, 0.014)).put('glow', box(0.17, 0.024, 0.014, 0.004), [0, 0.115, 0.463], [-0.3, 0, 0])
      .put('dark', box(0.38, 0.28, 0.12, 0.025), [0, 0.24, -0.4])
    lens(m, 0.026, [0.13, 0.27, 0.42], 0.05)
    vents(m, 5, 0.3, 0.04, [0, 0.16, -0.46], -0.5)
    for (const s of pair) m.put('steel', bar(0.045, 0.3, 0.04, 12), [s * 0.14, 0.5, -0.34], [-0.2, 0, 0]).put('dark', cup(0.052, 0.08, 0.012), [s * 0.14, 0.65, -0.372], [-0.2, 0, 0]), m.put('steel', hose([[s * 0.2, 0.1, -0.34], [s * 0.26, 0.0, -0.25], [s * 0.14, -0.1, -0.12]], 0.02))
    mind(m, 0.085, 0.24, [0, 0.52, -0.1], [Math.PI / 2, 0, 0])
    m.put('paint', side([[-0.26, 0.46], [-0.24, 0.6], [-0.16, 0.6], [-0.14, 0.46]], 0.3, 0.016)).put('decal', mark(0.19, 0.19, [1, 0, 1, 1]), [0.2315, 0.29, -0.1], [0, Math.PI / 2, 0]).put('decal', mark(0.19, 0.19, [0, 0, 1, 1]), [-0.2315, 0.29, -0.1], [0, -Math.PI / 2, 0])
    bolts(m, 0.016, [[-0.13, 0.45, 0.2], [0.13, 0.45, 0.2], [-0.13, 0.4, 0.3], [0.13, 0.4, 0.3]], [0.4, 0, 0])
    for (const s of pair) {
      const n = s < 0 ? 'l' : 'r'
      m.on(n + 'gun')
      joint(m, 0.09, 0.14, [s * -0.06, 0, 0])
      m.put('paint', side([[-0.22, -0.1], [-0.24, 0.08], [-0.12, 0.16], [0.14, 0.15], [0.24, 0.06], [0.24, -0.1], [0.05, -0.14]], 0.18, 0.025), [s * 0.08, 0, 0]).put('trim', box(0.186, 0.04, 0.3, 0.008), [s * 0.08, -0.06, 0.0])
      if (s > 0) {
        // Six barrels that turn.
        m.put('dark', bar(0.085, 0.12, 0.08, 16), [s * 0.08, 0, 0.27], [Math.PI / 2, 0, 0])
        m.on('spin').put('dark', bar(0.03, 0.34, 0.03, 8), [0, 0, 0.16], [Math.PI / 2, 0, 0])
        for (let i = 0; i < 6; i++) m.put('steel', cup(0.02, 0.42, 0.007, 0.06, 0.02, 9), [Math.sin((i * Math.PI) / 3) * 0.052, Math.cos((i * Math.PI) / 3) * 0.052, 0.2], [Math.PI / 2, 0, 0])
        for (const z of [0.12, 0.34]) m.put('dark', bar(0.08, 0.03, 0.08, 16, 0.006), [0, 0, z], [Math.PI / 2, 0, 0])
      } else {
        m.put('dark', box(0.17, 0.17, 0.14, 0.02), [s * 0.08, 0, 0.27])
        for (const x of [-0.04, 0.04]) for (const y of [-0.04, 0.04]) m.put('steel', cup(0.034, 0.1, 0.007, 0.07), [s * 0.08 + x, y, 0.32], [Math.PI / 2, 0, 0]), m.put('hazard', ball(0.022, 1.2, 8, 0), [s * 0.08 + x, y, 0.31], [Math.PI / 2, 0, 0])
      }
      m.on(n + 'thigh').put('dark', box(0.13, 0.42, 0.14, 0.025), [0, -0.22, 0]).put('paint', side([[-0.03, 0.03], [0.11, 0.05], [0.16, -0.14], [0.12, -0.35], [0.0, -0.4]], 0.18, 0.028)).put('hazard', box(0.184, 0.03, 0.08, 0.006), [0, -0.3, 0.085])
      piston(m, 0.34, 0.03, [0, -0.22, -0.1])
      m.on(n + 'shin')
      joint(m, 0.09, 0.19, [0, 0, 0])
      m.put('dark', box(0.1, 0.44, 0.11, 0.02), [0, -0.25, 0]).put('paint', side([[0.02, 0.1], [0.13, 0.08], [0.15, -0.12], [0.1, -0.36], [0.0, -0.38]], 0.17, 0.025))
      for (const k of pair) piston(m, 0.3, 0.02, [k * 0.045, -0.24, -0.085])
      m.on(n + 'shank')
      joint(m, 0.07, 0.16, [0, 0, 0])
      m.put('steel', box(0.095, 0.32, 0.1, 0.018, [1.15, 1.3]), [0, -0.17, 0]).put('paint', box(0.13, 0.17, 0.035, 0.01), [0, -0.12, 0.065])
      m.on(n + 'foot').put('dark', box(0.15, 0.07, 0.17, 0.018, [0.7, 0.7]), [0, 0.05, 0])
      for (const t of [-0.45, 0, 0.45]) m.put('steel', side([[0.02, 0.0], [0.02, 0.07], [0.12, 0.06], [0.24, 0.015], [0.25, 0]], 0.07, 0.01), [0, 0, 0], [0, t, 0])
      m.put('steel', side([[-0.02, 0.0], [-0.02, 0.06], [-0.16, 0.02], [-0.17, 0]].reverse() as [number, number][], 0.07, 0.01))
    }
  },
  drive(r, p, phase) {
    const { down, side: s, jolt } = drop(p), still = 1 - p.run, beat = (2 * Math.PI * p.stride) / big.long
    const high = mix(1.16 + 0.035 * bob(p, big.long) + 0.008 * Math.sin(phase * 0.9) * still - 0.02 * p.kick, 0.3, down)
    r.put('hips', v3(0.04 * Math.sin(beat) * p.run + 0.12 * s * down, high, -0.05 * p.kick - 0.08 * p.hit), turn(0.04 * p.run + 0.18 * down, 0.08 * Math.sin(beat) * p.run, 0.05 * Math.sin(beat) * p.run + s * (0.12 * jolt + 0.3 * down)))
    const scan = 0.22 * Math.sin(phase * 0.3) * still * (1 - +p.busy) * (1 - down)
    r.hang('hull', 'hips', [0, 0.2, 0], turn(0.05 * p.run - 0.05 * p.kick - 0.14 * p.hit - 0.4 * p.pitch + 0.28 * down, scan - 0.1 * Math.sin(beat) * p.run, 0.15 * s * p.hit))
    for (const k of pair) {
      const n = k < 0 ? 'l' : 'r'
      r.hang(n + 'gun', 'hull', [k * 0.31, 0.25, 0.02 - (k > 0 ? 0.05 * p.kick : 0)], turn(-0.6 * p.pitch + 0.08 * still + 0.04 * Math.sin(beat + k) * p.run + 0.75 * down, 0, k * 0.2 * down))
      stand(r, p, k, big, down, 0.24 * k)
    }
    r.hang('spin', 'rgun', [0.08, 0, 0.3], turn(0, 0, p.fireTime >= 0 ? 26 * p.fireTime * p.fireTime : 0))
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

export const robots: Record<RobotKind, Design> = { tick, picket, hound, eye, lancer, rampart, mender, walker, colossus }
// Which machine a role in the rules is.
export const robotFor: Record<string, RobotKind> = { Hunter: 'hound', Sentinel: 'eye', Titan: 'walker', Tick: 'tick', Picket: 'picket', Lancer: 'lancer', Rampart: 'rampart', Mender: 'mender', Colossus: 'colossus' }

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
