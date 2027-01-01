import * as T from 'three'
import { smooth } from './soldierMotion.ts'
import { bodyOf, skin, type Look } from './sculpt.ts'
import type { pose } from './playback.ts'

// The Concord's machines. Each has somebody in it: the lit cell is where they keep the mind.
// Their bodies come from Blender (scripts/robots), with one bone to each part that moves. `drive` stands one up for one moment of one pose, and
// works from nothing but the pose, so a skipped or replayed turn always looks the same.
type Pose = ReturnType<typeof pose>
type Seat = { at: T.Vector3; q: T.Quaternion }
export type RobotKind = 'tick' | 'picket' | 'hound' | 'eye' | 'longarm' | 'rampart' | 'mender' | 'walker' | 'colossus'
type P3 = [number, number, number]
type Design = { drive: (r: Rig, p: Pose, phase: number) => void; muzzle: [string, P3]; tall: number }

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

// ---- The machines ----


// A mine with legs. It comes to you.
const tick: Design = {
  tall: 0.62, muzzle: ['body', [0, 0.05, 0.25]],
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
// `hold` is what the hand's round: which way the fingers and the palm point on the gun, and whether it's a handle, which
// goes through the fist, or a flat, which lies along the palm. How much it's let go is `slack`.
type Hold = { on: string; f: P3; n: P3; flat?: boolean; slack?: number }
function arm(r: Rig, k: Build, q: number, hand: T.Vector3, hold: Hold, pole = v3(q * 0.75, -0.75, -0.45)) {
  const n = q < 0 ? 'l' : 'r', from = r.point('chest', [q * 0.212 * k.wide, 0.235 * k.tall, 0]), on = r.seats[hold.on].q, slack = hold.slack ?? 0
  const f = v3(...hold.f).applyQuaternion(on).normalize(), palm = v3(...hold.n).applyQuaternion(on)
  palm.addScaledVector(f, -palm.dot(f)).normalize()
  const lie = new T.Quaternion().setFromRotationMatrix(basis.makeBasis(v3().crossVectors(f, palm), f.clone().negate(), palm.clone().negate()))
  const wrist = v3(0, (hold.flat ? 0.066 : 0.112) * k.tall, (hold.flat ? 0.018 : 0.032) * k.wide).applyQuaternion(lie).multiplyScalar(1 - slack).add(hand)
  const end = r.limb(n + 'arm', n + 'fore', from, wrist, reach.arm * k.tall, 0.235 * k.tall, pole)
  r.put(n + 'hand', end, lie.slerp(r.seats[n + 'fore'].q, slack))
  // The pad follows the arm about a third of the way up.
  const out = clamp(v3().subVectors(hand, from).dot(v3(0, 0, 1).applyQuaternion(r.seats.chest.q)) / (0.5 * k.tall), -1, 1)
  r.hang(n + 'pad', 'chest', [q * 0.212 * k.wide, 0.245 * k.tall, 0], turn(-0.35 * out, 0, q * -0.18))
}
// Round a pistol grip, with the thumb up. And under a barrel, with the fingers coming up the far side.
const trigger: Hold = { on: 'gun', f: [-0.1, -0.24, 1], n: [-1, 0, 0] }, under: Hold = { on: 'gun', f: [0.8, 0.12, 0.6], n: [-0.1, 1, 0.05], flat: true }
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
    arm(r, k, q, hand, q > 0 ? trigger : { ...under, slack: c.limp })
  }
}

// The line soldier. They made it look like a person because people stop for a person.
const line: Build = { tall: 0.95, wide: 0.98, long: 1.2, lift: 0.13, gait: 1 }
const picket: Design = {
  tall: 1.78, muzzle: ['gun', [0, 0.005, 0.6]],
  drive(r, p, phase) {
    const c = carry(r, p, phase, line, -0.3 * firing(p))
    shoulder(r, p, line, c, [0.1, 0.27, 0.27], [0.07, 0.09, 0.25], [0, -0.06, -0.072], [0, -0.03, 0.2])
  },
}

// The patient one. It finds somebody, and then it takes its time.
const thin: Build = { tall: 1.06, wide: 0.9, long: 1.25, lift: 0.14, gait: 0.8 }
const longarm: Design = {
  tall: 1.98, muzzle: ['gun', [0, 0.02, 0.98]],
  drive(r, p, phase) {
    const c = carry(r, p, phase, thin, -0.35 * firing(p))
    shoulder(r, p, thin, c, [0.1, 0.25, 0.3], [0.06, 0.07, 0.27], [0, -0.065, -0.1], [0, -0.036, 0.24])
    // It has to charge, and you can see it do it.
    if (r.look && p.fireTime >= 0) r.look.power.value *= 1 + 2.4 * smooth(p.fireTime / 0.29) * (1 - smooth((p.fireTime - 0.29) / 0.2))
  },
}

// A door with somebody behind it.
const broad: Build = { tall: 1.08, wide: 1.28, long: 1.1, lift: 0.12, gait: 0.7 }
const rampart: Design = {
  tall: 2.02, muzzle: ['gun', [0, 0.02, 0.36]],
  drive(r, p, phase) {
    const c = carry(r, p, phase, broad, 0.12 * (1 - p.run)), open = c.aim
    // The shield stays up and square to you. It only leans out of the way to shoot.
    const held = r.point('chest', c.at(-0.13 - 0.08 * open, 0.04, 0.4 - 0.05 * p.hit)), yaw = 0.1 + 0.28 * open
    r.put('shield', held.clone().setY(Math.max(0.82, held.y)).lerp(v3(-0.55, 0.08, 0.1), c.down), turn(-0.06 + 0.05 * p.run - 0.25 * p.hit, -yaw).slerp(turn(-Math.PI / 2 + 0.06, 0.5 * c.s), c.down))
    arm(r, broad, -1, r.point('shield', [0, 0.02, -0.09]).lerp(v3(-0.58, 0.08, -0.5), c.limp), { on: 'shield', f: [0.2, -0.1, 1], n: [1, 0, -0.2], slack: c.limp })
    const low = 1 - c.aim, [x, y, z] = c.at(mix(0.2, 0.235, low), mix(0.21, -0.06, low), mix(0.36, 0.2, low))
    r.hang('gun', 'chest', [x, y - 0.1 * c.down, z - 0.06 * p.kick], turn(0.4 * low - p.pitch - 0.08 * p.kick, -0.08, 0))
    letGo(r, broad, c)
    arm(r, broad, 1, r.point('gun', [0, -0.065, -0.07]), trigger)
  },
}

// The one you hear before you see: the same shape as the others, and half as big again.
const huge: Build = { tall: 1.36, wide: 1.72, long: 1.5, lift: 0.17, gait: 0.8 }
const walker: Design = {
  tall: 2.55, muzzle: ['gun', [0, 0, 0.78]],
  drive(r, p, phase) {
    const c = carry(r, p, phase, huge, -0.12)
    // Too heavy to shoulder. It fires from the hip.
    const low = 1 - c.aim, [x, y, z] = c.at(0.13, mix(0.02, -0.06, low), 0.26)
    r.hang('gun', 'chest', [x, y, z - 0.05 * p.kick], turn(0.16 * low - p.pitch - 0.02 * p.kick - 0.05 * p.run, 0.12 - 0.3 * low - 0.4 * c.down, 0))
    letGo(r, huge, c)
    r.hang('spin', 'gun', [0, 0, 0.3], turn(0, 0, p.fireTime >= 0 ? 26 * p.fireTime * p.fireTime : 0))
    arm(r, huge, 1, r.point('gun', [0, -0.11, -0.215]), trigger, v3(0.7, -0.3, -0.7))
    arm(r, huge, -1, r.point('gun', [-0.1, 0.17, 0.1]).lerp(v3(-0.75, 0.12, -0.85), c.limp), { on: 'gun', f: [0.1, -0.2, 1], n: [0, -1, -0.2], slack: c.limp })
  },
}

// ---- And the ones that aren't ----
// The hound. It used to be a drone with a bad temper. Now it has teeth.
const hound: Design = {
  tall: 0.98, muzzle: ['head', [0, 0, 0.34]],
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
  tall: 1.4, muzzle: ['torch', [0, -0.24, 0]],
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
  tall: 3.0, muzzle: ['gun', [0, 0.02, 0.98]],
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
// Every machine standing still, as a matrix for each bone. The models are painted standing like this.
export function resting() {
  return Object.fromEntries(Object.entries(robots).map(([kind, design]) => {
    const rig = new Rig()
    design.drive(rig, idle, 0)
    return [kind, Object.fromEntries(Object.entries(rig.seats).map(([n, s]) => [n, new T.Matrix4().compose(s.at, s.q, v3(1, 1, 1)).elements]))]
  }))
}

const ours = new T.Color(0x7fd6ff), theirs = new T.Color(0xff4326)
export function robot(kind: RobotKind, own: () => boolean, share: { fill: { value: number }; outline: { value: number } }, thin: (o: T.Mesh) => void) {
  const body = bodyOf('robots/' + kind)
  if (!body) return
  const design = robots[kind], names = body.bones, rig = new Rig(), side = { value: theirs.clone() }
  const { mat, look } = skin(body, { ...share, side }), holder = new T.Group(), muzzle = new T.Object3D()
  rig.look = look
  const bones = names.map(() => new T.Bone()), mesh = new T.SkinnedMesh(body.geometry, mat), full = new T.Matrix4().makeScale(body.reach, body.reach, body.reach)
  mesh.add(...bones)
  // Places are kept as fractions of the longest one, so each bone blows its own part up to size.
  mesh.bind(new T.Skeleton(bones, bones.map(() => full)), new T.Matrix4())
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.userData.lists = body.lists
  thin(mesh)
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
